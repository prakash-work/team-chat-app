import { create } from 'zustand';

export interface Message {
  id: string;
  channelId: string;
  content: string;
  createdAt: string;
  author: { id: string; displayName: string };
}

interface MessageState {
  messages: Record<string, Message[]>;
  sendError: string | null;
  addMessage: (message: Message) => void;
  setSendError: (error: string | null) => void;
}

export const useMessageStore = create<MessageState>()((set) => ({
  messages: {},
  sendError: null,
  addMessage: (message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [message.channelId]: [...(state.messages[message.channelId] ?? []), message],
      },
    })),
  setSendError: (error) => set({ sendError: error }),
}));
