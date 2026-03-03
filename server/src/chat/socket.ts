import http from 'http';
import { Server } from 'socket.io';
import { verifyAccessToken } from '../auth/auth.middleware.js';
import { createMessage } from './message.service.js';
import { setIo } from '../lib/socket-instance.js';
import prisma from '../prisma.js';

interface SocketData {
  userId: string;
  displayName: string;
}

export const onlineSet = new Map<string, { userId: string; teamId: string }>();

export function initSocketServer(httpServer: http.Server): Server {
  const io = new Server<Record<string, never>, Record<string, never>, Record<string, never>, SocketData>(httpServer, { cors: { origin: false } });
  setIo(io);

  io.use(async (socket, next) => {
    const cookieHeader = socket.handshake.headers.cookie ?? '';
    const match = cookieHeader.match(/(?:^|;\s*)accessToken=([^;]+)/);
    const token = match ? match[1] : null;

    if (!token) {
      return next(new Error('401'));
    }

    try {
      const { userId } = verifyAccessToken(token);
      socket.data.userId = userId;

      const user = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
      socket.data.displayName = user?.displayName ?? '';
      next();
    } catch {
      next(new Error('401'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('team:join', ({ teamId }) => {
      socket.join(`team:${teamId}`);
      onlineSet.set(socket.id, { userId: socket.data.userId, teamId });
    });

    socket.on('disconnect', () => {
      onlineSet.delete(socket.id);
    });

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

    socket.on('typing:start', ({ channelId }) => {
      if (!channelId) return;
      socket.to(`channel:${channelId}`).emit('typing:start', {
        channelId,
        userId: socket.data.userId,
        displayName: socket.data.displayName,
      });
    });

    socket.on('typing:stop', ({ channelId }) => {
      if (!channelId) return;
      socket.to(`channel:${channelId}`).emit('typing:stop', {
        channelId,
        userId: socket.data.userId,
      });
    });
  });

  return io;
}
