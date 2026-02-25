import { describe, test, expect, beforeEach, afterAll } from 'vitest';
import http from 'http';
import { io as ioc, Socket } from 'socket.io-client';
import { Server } from 'socket.io';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { testPrisma, resetDb } from '../test-helpers.js';
import app from '../app.js';
import { initSocketServer } from './socket.js';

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
