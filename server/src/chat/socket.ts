import http from 'http';
import { Server } from 'socket.io';
import { verifyAccessToken } from '../auth/auth.middleware.js';
import { createMessage } from './message.service.js';

export function initSocketServer(httpServer: http.Server): Server {
  const io = new Server(httpServer, { cors: { origin: false } });

  io.use((socket, next) => {
    const cookieHeader = socket.handshake.headers.cookie ?? '';
    const match = cookieHeader.match(/(?:^|;\s*)accessToken=([^;]+)/);
    const token = match ? match[1] : null;

    if (!token) {
      return next(new Error('401'));
    }

    try {
      const { userId } = verifyAccessToken(token);
      socket.data.userId = userId;
      next();
    } catch {
      next(new Error('401'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('channel:join', ({ channelId }) => {
      socket.join(`channel:${channelId}`);
    });

    socket.on('channel:leave', ({ channelId }) => {
      socket.leave(`channel:${channelId}`);
    });

    socket.on('message:send', async ({ channelId, content }) => {
      if (!content || !content.trim()) {
        socket.emit('message:error', { message: 'Message content cannot be empty' });
        return;
      }
      const authorId = socket.data.userId;
      const message = await createMessage({ channelId, authorId, content });
      io.to(`channel:${channelId}`).emit('message:new', {
        id: message.id,
        channelId: message.channelId,
        content: message.content,
        createdAt: message.createdAt,
        author: message.author,
      });
    });
  });

  return io;
}
