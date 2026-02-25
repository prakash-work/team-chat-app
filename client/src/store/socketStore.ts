import { create } from 'zustand';
import { Socket } from 'socket.io-client';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

interface SocketState {
  socket: Socket | null;
  status: ConnectionStatus;
  connect: (url: string) => void;
  disconnect: () => void;
}

export const useSocketStore = create<SocketState>()((set) => ({
  socket: null,
  status: 'disconnected',
  connect: (_url: string) => {},
  disconnect: () => {},
}));
