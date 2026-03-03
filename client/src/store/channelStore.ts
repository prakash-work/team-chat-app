import { create } from 'zustand';
import type { ChannelResponse } from '../api/channel';

interface ChannelState {
  channels: ChannelResponse[];
  isLoading: boolean;
  error: string | null;
  unreadCounts: Record<string, number>;
  setChannels: (channels: ChannelResponse[]) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  addChannel: (channel: ChannelResponse) => void;
  setUnreadCounts: (counts: Record<string, number>) => void;
  incrementUnread: (channelId: string) => void;
  clearUnread: (channelId: string) => void;
}

export const useChannelStore = create<ChannelState>()((set) => ({
  channels: [],
  isLoading: false,
  error: null,
  unreadCounts: {},
  setChannels: (channels) => set({ channels }),
  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),
  addChannel: (channel) =>
    set((state) => {
      if (state.channels.some((c) => c.id === channel.id)) {
        return state;
      }
      return { channels: [...state.channels, channel] };
    }),
  setUnreadCounts: (counts) => set({ unreadCounts: counts }),
  incrementUnread: (channelId) =>
    set((s) => ({
      unreadCounts: { ...s.unreadCounts, [channelId]: (s.unreadCounts[channelId] ?? 0) + 1 },
    })),
  clearUnread: (channelId) =>
    set((s) => ({
      unreadCounts: { ...s.unreadCounts, [channelId]: 0 },
    })),
}));
