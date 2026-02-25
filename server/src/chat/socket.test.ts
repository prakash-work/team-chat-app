import { describe, test, expect, afterAll, afterEach } from 'vitest';
import http from 'http';
import { io as ioc, type Socket as ClientSocket } from 'socket.io-client';
import { Server } from 'socket.io';
import app from '../app.js';
import { initSocketServer } from './socket.js';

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
  test('socket.io server is reachable on the same port as the HTTP server', async () => {
    const { httpServer, io, port } = await createTestServer();
    const client = ioc(`http://localhost:${port}`, { autoConnect: false });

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
});
