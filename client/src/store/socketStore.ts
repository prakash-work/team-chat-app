import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

interface SocketState {
  socket: Socket | null;
  status: ConnectionStatus;
  reconnecting: boolean;
  hasConnected: boolean;
  connect: (url: string) => void;
  disconnect: () => void;
}

export const useSocketStore = create<SocketState>()((set, get) => ({
  socket: null,
  status: 'disconnected',
  reconnecting: false,
  hasConnected: false,
  connect: (url: string) => {
    if (get().status !== 'disconnected') return;
    set({ status: 'connecting' });
    const socket = io(url, { withCredentials: true });
    socket.on('connect', () => {
      set({ status: 'connected', socket, hasConnected: true, reconnecting: false });
    });
    socket.on('disconnect', () => {
      set((s) => ({ status: 'disconnected', reconnecting: s.hasConnected }));
    });
  },
  disconnect: () => {
    const { socket } = get();
    socket?.disconnect();
    set({ socket: null, status: 'disconnected' });
  },
}));
