import http from 'http';
import { Server } from 'socket.io';

export function initSocketServer(httpServer: http.Server): Server {
  const io = new Server(httpServer, { cors: { origin: false } });
  return io;
}
