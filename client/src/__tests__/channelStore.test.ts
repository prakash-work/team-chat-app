import { describe, it, expect, beforeEach } from 'vitest';
import { useChannelStore } from '../store/channelStore';
import type { ChannelResponse } from '../api/channel';

const mockChannel1: ChannelResponse = {
  id: 'c1',
  name: 'general',
  description: null,
  isDefault: true,
  createdAt: '2026-01-01T00:00:00Z',
  unreadCount: 0,
};

const mockChannel2: ChannelResponse = {
  id: 'c2',
  name: 'random',
  description: null,
  isDefault: false,
  createdAt: '2026-01-01T00:01:00Z',
  unreadCount: 0,
};

describe('channelStore', () => {
  beforeEach(() => {
    useChannelStore.setState({ channels: [], isLoading: false, error: null, unreadCounts: {} });
  });

  it('initial state has empty channels array, isLoading false, error null', () => {
    const state = useChannelStore.getState();
    expect(state.channels).toEqual([]);
    expect(state.isLoading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('setChannels replaces the channel list', () => {
    useChannelStore.getState().setChannels([mockChannel1, mockChannel2]);
    expect(useChannelStore.getState().channels).toEqual([mockChannel1, mockChannel2]);
  });

  it('addChannel appends a new channel to the list', () => {
    useChannelStore.setState({ channels: [mockChannel1] });
    useChannelStore.getState().addChannel(mockChannel2);
    const channels = useChannelStore.getState().channels;
    expect(channels).toHaveLength(2);
    expect(channels[1]).toEqual(mockChannel2);
  });

  it('addChannel does not duplicate a channel that already exists by id', () => {
    useChannelStore.setState({ channels: [mockChannel1] });
    useChannelStore.getState().addChannel(mockChannel1);
    expect(useChannelStore.getState().channels).toHaveLength(1);
  });

  it('initial state has empty unreadCounts', () => {
    expect(useChannelStore.getState().unreadCounts).toEqual({});
  });

  it('setUnreadCounts replaces the unreadCounts map', () => {
    useChannelStore.setState({ unreadCounts: { c0: 99 } });
    useChannelStore.getState().setUnreadCounts({ c1: 5, c2: 0 });
    expect(useChannelStore.getState().unreadCounts).toEqual({ c1: 5, c2: 0 });
  });

  it('incrementUnread increments the count for the given channel by 1', () => {
    useChannelStore.setState({ unreadCounts: { c1: 2 } });
    useChannelStore.getState().incrementUnread('c1');
    expect(useChannelStore.getState().unreadCounts['c1']).toBe(3);
  });

  it('incrementUnread initializes count to 1 when channel had no prior entry', () => {
    useChannelStore.setState({ unreadCounts: {} });
    useChannelStore.getState().incrementUnread('c1');
    expect(useChannelStore.getState().unreadCounts['c1']).toBe(1);
  });

  it('clearUnread sets the count for the given channel to 0', () => {
    useChannelStore.setState({ unreadCounts: { c1: 7 } });
    useChannelStore.getState().clearUnread('c1');
    expect(useChannelStore.getState().unreadCounts['c1']).toBe(0);
  });

  it('incrementUnread is a no-op on unknown channelId — initializes to 1', () => {
    useChannelStore.setState({ unreadCounts: {} });
    useChannelStore.getState().incrementUnread('unknown');
    expect(useChannelStore.getState().unreadCounts['unknown']).toBe(1);
  });

  it('clearUnread on a channel not in unreadCounts sets it to 0 and leaves rest untouched', () => {
    useChannelStore.setState({ unreadCounts: { c1: 3 } });
    useChannelStore.getState().clearUnread('unknown');
    expect(useChannelStore.getState().unreadCounts).toEqual({ c1: 3, unknown: 0 });
  });
});
