import { create } from 'zustand';

interface TypingEntry {
  userId: string;
  displayName: string;
}

interface TypingState {
  typing: Record<string, TypingEntry[]>;
  setTyping: (channelId: string, entry: TypingEntry) => void;
  clearTyping: (channelId: string, userId: string) => void;
  clearChannel: (channelId: string) => void;
}

export const useTypingStore = create<TypingState>()((set) => ({
  typing: {},

  setTyping: (channelId, entry) =>
    set((state) => ({
      typing: {
        ...state.typing,
        [channelId]: [
          ...(state.typing[channelId] ?? []).filter((e) => e.userId !== entry.userId),
          entry,
        ],
      },
    })),

  clearTyping: (channelId, userId) =>
    set((state) => ({
      typing: {
        ...state.typing,
        [channelId]: (state.typing[channelId] ?? []).filter((e) => e.userId !== userId),
      },
    })),

  clearChannel: (channelId) =>
    set((state) => ({
      typing: { ...state.typing, [channelId]: [] },
    })),
}));
