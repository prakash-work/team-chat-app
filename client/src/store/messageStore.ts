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
  cursors: Record<string, string | null>;
  hasMore: Record<string, boolean>;
  historyLoading: Record<string, boolean>;
  historyError: Record<string, string | null>;
  addMessage: (message: Message) => void;
  setSendError: (error: string | null) => void;
  setMessages: (channelId: string, messages: Message[]) => void;
  prependMessages: (channelId: string, messages: Message[]) => void;
  setHistoryLoading: (channelId: string, loading: boolean) => void;
  setHistoryError: (channelId: string, error: string | null) => void;
  setHasMore: (channelId: string, hasMore: boolean) => void;
  setCursor: (channelId: string, cursor: string | null) => void;
}

export const useMessageStore = create<MessageState>()((set) => ({
  messages: {},
  sendError: null,
  cursors: {},
  hasMore: {},
  historyLoading: {},
  historyError: {},
  addMessage: (message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [message.channelId]: [...(state.messages[message.channelId] ?? []), message],
      },
    })),
  setSendError: (error) => set({ sendError: error }),
  setMessages: (channelId, messages) =>
    set((state) => ({
      messages: { ...state.messages, [channelId]: messages },
    })),
  prependMessages: (channelId, messages) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [channelId]: [...messages, ...(state.messages[channelId] ?? [])],
      },
    })),
  setHistoryLoading: (channelId, loading) =>
    set((state) => ({
      historyLoading: { ...state.historyLoading, [channelId]: loading },
    })),
  setHistoryError: (channelId, error) =>
    set((state) => ({
      historyError: { ...state.historyError, [channelId]: error },
    })),
  setHasMore: (channelId, hasMore) =>
    set((state) => ({
      hasMore: { ...state.hasMore, [channelId]: hasMore },
    })),
  setCursor: (channelId, cursor) =>
    set((state) => ({
      cursors: { ...state.cursors, [channelId]: cursor },
    })),
}));
