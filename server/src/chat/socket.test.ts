import { describe, test, expect, beforeEach, afterAll } from 'vitest';
import http from 'http';
import { io as ioc, Socket } from 'socket.io-client';
import { Server } from 'socket.io';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { testPrisma, resetDb } from '../test-helpers.js';
import app from '../app.js';
import { initSocketServer, onlineSet } from './socket.js';
import { getIo } from '../lib/socket-instance.js';

function makeToken(userId = 'test-user-id') {
  return jwt.sign({ userId, jti: 'test-jti' }, process.env.JWT_ACCESS_SECRET!);
}

function createTestServer(): Promise<{ httpServer: http.Server; io: Server; port: number }> {
  return new Promise((resolve) => {
    const httpServer = http.createServer(app);
    const io = initSocketServer(httpServer);
    httpServer.listen(0, () => {
      const addr = httpServer.address() as { port: number };
      resolve({ httpServer, io, port: addr.port });
    });
  });
}

function closeServer(httpServer: http.Server, io: Server): Promise<void> {
  return new Promise((resolve) => {
    io.close(() => {
      httpServer.close(() => resolve());
    });
  });
}

function waitForEvent<T>(client: Socket, event: string, timeout = 2000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for '${event}'`)), timeout);
    client.once(event, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

function noEventReceived(client: Socket, event: string, timeout = 300): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(), timeout);
    client.once(event, () => {
      clearTimeout(timer);
      reject(new Error(`Unexpectedly received event '${event}'`));
    });
  });
}

function connectClient(port: number, token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const client = ioc(`http://localhost:${port}`, {
      autoConnect: false,
      extraHeaders: { cookie: `accessToken=${token}` },
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', reject);
    client.connect();
  });
}

describe('Socket.IO server', () => {
  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('socket.io server is reachable on the same port as the HTTP server', async () => {
    const { httpServer, io, port } = await createTestServer();
    const client = ioc(`http://localhost:${port}`, {
      autoConnect: false,
      extraHeaders: { cookie: `accessToken=${makeToken()}` },
    });

    try {
      await new Promise<void>((resolve, reject) => {
        client.on('connect', () => resolve());
        client.on('connect_error', reject);
        client.connect();
      });
      expect(client.connected).toBe(true);
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('rejects connection when accessToken cookie is missing', async () => {
    const { httpServer, io, port } = await createTestServer();
    const client = ioc(`http://localhost:${port}`, { autoConnect: false });

    try {
      const error = await new Promise<Error>((resolve, reject) => {
        client.on('connect_error', (err) => resolve(err));
        client.on('connect', () => reject(new Error('Should not have connected')));
        client.connect();
      });
      expect(error).toBeDefined();
      expect(client.connected).toBe(false);
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('rejects connection when accessToken cookie is malformed', async () => {
    const { httpServer, io, port } = await createTestServer();
    const client = ioc(`http://localhost:${port}`, {
      autoConnect: false,
      extraHeaders: { cookie: 'accessToken=notavalidjwt' },
    });

    try {
      const error = await new Promise<Error>((resolve, reject) => {
        client.on('connect_error', (err) => resolve(err));
        client.on('connect', () => reject(new Error('Should not have connected')));
        client.connect();
      });
      expect(error).toBeDefined();
      expect(client.connected).toBe(false);
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('rejects connection when accessToken cookie is expired', async () => {
    const { httpServer, io, port } = await createTestServer();
    const expiredToken = jwt.sign(
      { userId: 'user-123', jti: 'test-jti' },
      process.env.JWT_ACCESS_SECRET!,
      { expiresIn: '0s' }
    );
    const client = ioc(`http://localhost:${port}`, {
      autoConnect: false,
      extraHeaders: { cookie: `accessToken=${expiredToken}` },
    });

    try {
      const error = await new Promise<Error>((resolve, reject) => {
        client.on('connect_error', (err) => resolve(err));
        client.on('connect', () => reject(new Error('Should not have connected')));
        client.connect();
      });
      expect(error).toBeDefined();
      expect(client.connected).toBe(false);
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('rejects connection when accessToken cookie is present but signed with wrong secret', async () => {
    const { httpServer, io, port } = await createTestServer();
    const wrongSecretToken = jwt.sign({ userId: 'user-123', jti: 'test-jti' }, 'wrong-secret');
    const client = ioc(`http://localhost:${port}`, {
      autoConnect: false,
      extraHeaders: { cookie: `accessToken=${wrongSecretToken}` },
    });

    try {
      const error = await new Promise<Error>((resolve, reject) => {
        client.on('connect_error', (err) => resolve(err));
        client.on('connect', () => reject(new Error('Should not have connected')));
        client.connect();
      });
      expect(error).toBeDefined();
      expect(client.connected).toBe(false);
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('accepts connection and stores userId when accessToken cookie is valid', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'socket-valid@test.com', password: 'password123', displayName: 'Socket User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');
    const userId = registerRes.body.user.id;

    let capturedUserId: string | undefined;
    io.on('connection', (socket) => {
      capturedUserId = socket.data.userId;
    });

    const client = ioc(`http://localhost:${port}`, {
      autoConnect: false,
      extraHeaders: { cookie: `accessToken=${accessToken}` },
    });

    try {
      await new Promise<void>((resolve, reject) => {
        client.on('connect', () => resolve());
        client.on('connect_error', reject);
        client.connect();
      });
      expect(client.connected).toBe(true);
      expect(capturedUserId).toBe(userId);
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });
});

describe('team:join', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('team:join adds the socket to the team room', async () => {
    const { httpServer, io, port } = await createTestServer();
    const clientA = await connectClient(port, makeToken('user-team-join-a'));
    const clientB = await connectClient(port, makeToken('user-team-join-b'));

    try {
      clientA.emit('team:join', { teamId: 'team-abc' });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const pingPromise = waitForEvent<{ ok: boolean }>(clientA, 'test:ping');
      const noPingPromise = noEventReceived(clientB, 'test:ping');

      io.to('team:team-abc').emit('test:ping', { ok: true });

      const ping = await pingPromise;
      expect(ping.ok).toBe(true);
      await noPingPromise;
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('getIo() returns the io instance after initSocketServer is called', async () => {
    const { httpServer, io, port } = await createTestServer();
    try {
      expect(getIo()).not.toBeNull();
      expect(getIo()).toBe(io);
    } finally {
      await closeServer(httpServer, io);
    }
  });
});

describe('channel:join / channel:leave', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('channel:join adds the socket to the channel room', async () => {
    const { httpServer, io, port } = await createTestServer();
    const token = makeToken('user-join-test');
    const clientA = await connectClient(port, token);
    const clientB = await connectClient(port, makeToken('user-b'));

    try {
      clientA.emit('channel:join', { channelId: 'room-test-channel' });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const pingPromise = waitForEvent<{ ok: boolean }>(clientA, 'test:ping');
      const noPingPromise = noEventReceived(clientB, 'test:ping');

      io.to('channel:room-test-channel').emit('test:ping', { ok: true });

      const ping = await pingPromise;
      expect(ping.ok).toBe(true);
      await noPingPromise;
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('channel:leave removes the socket from the channel room', async () => {
    const { httpServer, io, port } = await createTestServer();
    const clientA = await connectClient(port, makeToken('user-leave-test'));

    try {
      clientA.emit('channel:join', { channelId: 'leave-test' });
      await new Promise((resolve) => setTimeout(resolve, 50));

      clientA.emit('channel:leave', { channelId: 'leave-test' });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const noPingPromise = noEventReceived(clientA, 'test:ping');
      io.to('channel:leave-test').emit('test:ping', { ok: true });
      await noPingPromise;
    } finally {
      clientA.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('joining an already-joined room is idempotent — ping received exactly once', async () => {
    const { httpServer, io, port } = await createTestServer();
    const clientA = await connectClient(port, makeToken('user-idempotent'));

    try {
      clientA.emit('channel:join', { channelId: 'room-idempotent' });
      clientA.emit('channel:join', { channelId: 'room-idempotent' });
      await new Promise((resolve) => setTimeout(resolve, 50));

      let pingCount = 0;
      clientA.on('test:ping', () => { pingCount++; });

      io.to('channel:room-idempotent').emit('test:ping', {});
      await new Promise((resolve) => setTimeout(resolve, 300));

      expect(pingCount).toBe(1);
    } finally {
      clientA.disconnect();
      await closeServer(httpServer, io);
    }
  });
});

describe('channel:created broadcast', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('broadcasts channel:created to all sockets in the team room after POST', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'broadcast-creator@test.com', password: 'password123', displayName: 'Creator' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Broadcast Team' });
    const teamId = teamRes.body.team.id;

    const { httpServer, io, port } = await createTestServer();
    const clientA = await connectClient(port, accessToken);
    const clientB = await connectClient(port, makeToken('other-broadcast-user'));

    try {
      clientA.emit('team:join', { teamId });
      clientB.emit('team:join', { teamId });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const eventA = waitForEvent<{ name: string; id: string; createdAt: string }>(clientA, 'channel:created');
      const eventB = waitForEvent<{ name: string; id: string; createdAt: string }>(clientB, 'channel:created');

      await request(app)
        .post(`/api/teams/${teamId}/channels`)
        .set('Cookie', cookies.join('; '))
        .send({ name: 'announcements' });

      const [payloadA, payloadB] = await Promise.all([eventA, eventB]);

      expect(payloadA.name).toBe('announcements');
      expect(payloadA.id).toBeDefined();
      expect(payloadA.createdAt).toBeDefined();
      expect(payloadB.name).toBe('announcements');
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      await closeServer(httpServer, io);
    }
  });
});

describe('message:send', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
  });

  test('message:send broadcasts message:new with full author payload to the channel room', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'msg-broadcast@test.com', password: 'password123', displayName: 'Broadcast User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');
    const userId = registerRes.body.user.id;
    const displayName = registerRes.body.user.displayName;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Broadcast Team' });
    const channelId = teamRes.body.defaultChannel.id;

    const clientA = await connectClient(port, accessToken);
    const clientB = await connectClient(port, makeToken('other-user'));

    try {
      clientA.emit('channel:join', { channelId });
      clientB.emit('channel:join', { channelId });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const msgNewA = waitForEvent<{ id: string; channelId: string; content: string; createdAt: string; author: { id: string; displayName: string } }>(clientA, 'message:new');
      const msgNewB = waitForEvent<{ id: string; channelId: string; content: string; createdAt: string; author: { id: string; displayName: string } }>(clientB, 'message:new');

      clientA.emit('message:send', { channelId, content: 'Broadcast test' });

      const [payloadA, payloadB] = await Promise.all([msgNewA, msgNewB]);

      expect(payloadA.id).toBeTruthy();
      expect(payloadA.channelId).toBe(channelId);
      expect(payloadA.content).toBe('Broadcast test');
      expect(payloadA.createdAt).toBeTruthy();
      expect(payloadA.author.id).toBe(userId);
      expect(payloadA.author.displayName).toBe(displayName);

      expect(payloadB.id).toBe(payloadA.id);
      expect(payloadB.content).toBe('Broadcast test');
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('message:send emits message:error when content is empty or whitespace-only', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'msg-error@test.com', password: 'password123', displayName: 'Error User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Error Team' });
    const channelId = teamRes.body.defaultChannel.id;

    const clientA = await connectClient(port, accessToken);
    const clientB = await connectClient(port, makeToken('other-user-2'));

    try {
      clientA.emit('channel:join', { channelId });
      clientB.emit('channel:join', { channelId });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const errorPromise = waitForEvent<{ message: string }>(clientA, 'message:error');
      const noMsgNewPromise = noEventReceived(clientB, 'message:new');

      clientA.emit('message:send', { channelId, content: '   ' });

      const error = await errorPromise;
      expect(error.message).toBeTruthy();
      await noMsgNewPromise;

      const count = await testPrisma.message.count({ where: { channelId } });
      expect(count).toBe(0);
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('message:send persists message to the database', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'msg-persist@test.com', password: 'password123', displayName: 'Persist User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');
    const userId = registerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Persist Team' });
    const channelId = teamRes.body.defaultChannel.id;

    const client = await connectClient(port, accessToken);

    try {
      client.emit('channel:join', { channelId });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const msgNewPromise = waitForEvent(client, 'message:new', 3000);
      client.emit('message:send', { channelId, content: 'Hello world' });
      await msgNewPromise;

      const message = await testPrisma.message.findFirst({ where: { channelId } });
      expect(message).not.toBeNull();
      expect(message!.content).toBe('Hello world');
      expect(message!.channelId).toBe(channelId);
      expect(message!.authorId).toBe(userId);
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });
});

describe('socket middleware', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('attaches displayName to socket.data when a valid token is provided', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'alice-socket@test.com', password: 'password123', displayName: 'Alice' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');

    let capturedDisplayName: string | undefined;
    io.on('connection', (socket) => {
      capturedDisplayName = socket.data.displayName;
    });

    const client = await connectClient(port, accessToken);

    try {
      expect(capturedDisplayName).toBe('Alice');
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });
});

describe('presence tracking', () => {
  beforeEach(async () => {
    await resetDb();
    onlineSet.clear();
  });

  test('team:join adds { userId, teamId } to the online set', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'presence-join@test.com', password: 'password123', displayName: 'Presence User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');
    const userId = registerRes.body.user.id;

    let capturedSocketId: string | undefined;
    io.on('connection', (socket) => {
      capturedSocketId = socket.id;
    });

    const client = await connectClient(port, accessToken);
    try {
      client.emit('team:join', { teamId: 'team-xyz' });
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(capturedSocketId).toBeDefined();
      const entry = onlineSet.get(capturedSocketId!);
      expect(entry).toBeDefined();
      expect(entry!.userId).toBe(userId);
      expect(entry!.teamId).toBe('team-xyz');
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('disconnect removes the socket entry from the online set', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'presence-disconnect@test.com', password: 'password123', displayName: 'Disconnect User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');

    let capturedSocketId: string | undefined;
    io.on('connection', (socket) => {
      capturedSocketId = socket.id;
    });

    const client = await connectClient(port, accessToken);
    try {
      client.emit('team:join', { teamId: 'team-disco' });
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(onlineSet.has(capturedSocketId!)).toBe(true);

      client.disconnect();
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(onlineSet.has(capturedSocketId!)).toBe(false);
    } finally {
      await closeServer(httpServer, io);
    }
  });

  test('disconnecting one socket does not remove other sockets from the online set', async () => {
    const { httpServer, io, port } = await createTestServer();

    const regA = await request(app)
      .post('/api/auth/register')
      .send({ email: 'presence-a@test.com', password: 'password123', displayName: 'User A' });
    const cookiesA: string[] = regA.headers['set-cookie'];
    const tokenA = cookiesA
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');

    const regB = await request(app)
      .post('/api/auth/register')
      .send({ email: 'presence-b@test.com', password: 'password123', displayName: 'User B' });
    const cookiesB: string[] = regB.headers['set-cookie'];
    const tokenB = cookiesB
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');

    const socketIds: string[] = [];
    io.on('connection', (socket) => {
      socketIds.push(socket.id);
    });

    const clientA = await connectClient(port, tokenA);
    const clientB = await connectClient(port, tokenB);

    try {
      clientA.emit('team:join', { teamId: 'shared-team' });
      clientB.emit('team:join', { teamId: 'shared-team' });
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(socketIds.length).toBe(2);
      const [socketIdA, socketIdB] = socketIds;

      clientA.disconnect();
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(onlineSet.has(socketIdA)).toBe(false);
      expect(onlineSet.has(socketIdB)).toBe(true);
    } finally {
      clientB.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('team:join from same socket overwrites previous entry, not duplicates', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'presence-overwrite@test.com', password: 'password123', displayName: 'Overwrite User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');
    const userId = registerRes.body.user.id;

    let capturedSocketId: string | undefined;
    io.on('connection', (socket) => {
      capturedSocketId = socket.id;
    });

    const client = await connectClient(port, accessToken);
    try {
      client.emit('team:join', { teamId: 'team-a' });
      client.emit('team:join', { teamId: 'team-b' });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const entriesForUser = [...onlineSet.values()].filter((e) => e.userId === userId);
      expect(entriesForUser.length).toBe(1);
      expect(onlineSet.get(capturedSocketId!)?.teamId).toBe('team-b');
    } finally {
      client.disconnect();
      await closeServer(httpServer, io);
    }
  });
});

describe('typing indicators', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('typing:start broadcasts to other channel members with userId and displayName, excluding sender', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'typing-alice@test.com', password: 'password123', displayName: 'Alice' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');
    const userId = registerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Typing Team' });
    const channelId = teamRes.body.defaultChannel.id;

    const clientA = await connectClient(port, accessToken);
    const clientB = await connectClient(port, makeToken('user-typing-b'));

    try {
      clientA.emit('channel:join', { channelId });
      clientB.emit('channel:join', { channelId });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const receivePromise = waitForEvent<{ channelId: string; userId: string; displayName: string }>(clientB, 'typing:start');
      const noReceivePromise = noEventReceived(clientA, 'typing:start');

      clientA.emit('typing:start', { channelId });

      const received = await receivePromise;
      expect(received.channelId).toBe(channelId);
      expect(received.userId).toBe(userId);
      expect(received.displayName).toBe('Alice');
      await noReceivePromise;
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('typing:start is silently ignored if channelId is missing', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'typing-missing-ch@test.com', password: 'password123', displayName: 'Alice' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Missing Channel Team' });
    const channelId = teamRes.body.defaultChannel.id;

    const clientA = await connectClient(port, accessToken);
    const clientB = await connectClient(port, makeToken('user-missing-ch-b'));

    try {
      clientA.emit('channel:join', { channelId });
      clientB.emit('channel:join', { channelId });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const noReceivePromise = noEventReceived(clientB, 'typing:start');
      clientA.emit('typing:start', {}); // no channelId
      await noReceivePromise;
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      await closeServer(httpServer, io);
    }
  });

  test('typing:stop broadcasts to other channel members with userId, excluding sender', async () => {
    const { httpServer, io, port } = await createTestServer();

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'typing-stop@test.com', password: 'password123', displayName: 'Alice' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const accessToken = cookies
      .find((c: string) => c.startsWith('accessToken='))!
      .split(';')[0]
      .replace('accessToken=', '');
    const userId = registerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Typing Stop Team' });
    const channelId = teamRes.body.defaultChannel.id;

    const clientA = await connectClient(port, accessToken);
    const clientB = await connectClient(port, makeToken('user-typing-stop-b'));

    try {
      clientA.emit('channel:join', { channelId });
      clientB.emit('channel:join', { channelId });
      await new Promise((resolve) => setTimeout(resolve, 50));

      const receivePromise = waitForEvent<{ channelId: string; userId: string }>(clientB, 'typing:stop');
      const noReceivePromise = noEventReceived(clientA, 'typing:stop');

      clientA.emit('typing:stop', { channelId });

      const received = await receivePromise;
      expect(received.channelId).toBe(channelId);
      expect(received.userId).toBe(userId);
      await noReceivePromise;
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      await closeServer(httpServer, io);
    }
  });
});
