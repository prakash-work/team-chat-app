import { describe, test, expect, afterAll } from 'vitest';
import http from 'http';
import { io as ioc } from 'socket.io-client';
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
