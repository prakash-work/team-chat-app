import { describe, test, expect, beforeEach } from 'vitest';
import { useMessageStore } from '../store/messageStore';

describe('messageStore', () => {
  beforeEach(() => {
    useMessageStore.setState({
      messages: {},
      sendError: null,
      cursors: {},
      hasMore: {},
      historyLoading: {},
      historyError: {},
    });
  });

  test('initial state has empty messages map and null sendError', () => {
    const state = useMessageStore.getState();
    expect(state.messages).toEqual({});
    expect(state.sendError).toBeNull();
  });

  test('addMessage appends message to the correct channel bucket', () => {
    useMessageStore.setState({
      messages: {
        c1: [{ id: 'm1', channelId: 'c1', content: 'First', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } }],
      },
    });

    useMessageStore.getState().addMessage({
      id: 'm2',
      channelId: 'c1',
      content: 'Second',
      createdAt: '2024-01-01T00:01:00.000Z',
      author: { id: 'u1', displayName: 'Alice' },
    });

    const messages = useMessageStore.getState().messages['c1'];
    expect(messages).toHaveLength(2);
    expect(messages[1].id).toBe('m2');
  });

  test('addMessage creates a new bucket when channelId has no existing messages', () => {
    useMessageStore.setState({ messages: {} });

    useMessageStore.getState().addMessage({
      id: 'm1',
      channelId: 'c2',
      content: 'Hello',
      createdAt: '2024-01-01T00:00:00.000Z',
      author: { id: 'u1', displayName: 'Alice' },
    });

    expect(useMessageStore.getState().messages['c2']).toHaveLength(1);
  });

  test('addMessage does not mutate messages for other channels', () => {
    useMessageStore.setState({
      messages: {
        c1: [{ id: 'm1', channelId: 'c1', content: 'Existing', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } }],
      },
    });

    useMessageStore.getState().addMessage({
      id: 'm2',
      channelId: 'c2',
      content: 'New',
      createdAt: '2024-01-01T00:00:00.000Z',
      author: { id: 'u2', displayName: 'Bob' },
    });

    expect(useMessageStore.getState().messages['c1']).toHaveLength(1);
  });

  // Pagination state tests
  test('initial state has empty cursors, hasMore, historyLoading, and historyError maps', () => {
    const state = useMessageStore.getState();
    expect(state.cursors).toEqual({});
    expect(state.hasMore).toEqual({});
    expect(state.historyLoading).toEqual({});
    expect(state.historyError).toEqual({});
  });

  test('setMessages replaces messages for the given channel without affecting other channels', () => {
    useMessageStore.setState({
      messages: {
        c1: [{ id: 'm1', channelId: 'c1', content: 'Old', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } }],
      },
    });

    useMessageStore.getState().setMessages('c2', [
      { id: 'm2', channelId: 'c2', content: 'New', createdAt: '2024-01-01T00:01:00.000Z', author: { id: 'u2', displayName: 'Bob' } },
    ]);

    expect(useMessageStore.getState().messages['c1']).toHaveLength(1);
    expect(useMessageStore.getState().messages['c1'][0].id).toBe('m1');
    expect(useMessageStore.getState().messages['c2']).toHaveLength(1);
    expect(useMessageStore.getState().messages['c2'][0].id).toBe('m2');
  });

  test('prependMessages adds older messages to the front of the channel bucket', () => {
    useMessageStore.setState({
      messages: {
        c1: [
          { id: 'm3', channelId: 'c1', content: 'M3', createdAt: '2024-01-01T00:02:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
          { id: 'm4', channelId: 'c1', content: 'M4', createdAt: '2024-01-01T00:03:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
        ],
      },
    });

    useMessageStore.getState().prependMessages('c1', [
      { id: 'm1', channelId: 'c1', content: 'M1', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
      { id: 'm2', channelId: 'c1', content: 'M2', createdAt: '2024-01-01T00:01:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
    ]);

    const messages = useMessageStore.getState().messages['c1'];
    expect(messages).toHaveLength(4);
    expect(messages.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4']);
  });

  test('setHistoryLoading sets the loading flag for the given channelId only', () => {
    useMessageStore.getState().setHistoryLoading('c1', true);

    expect(useMessageStore.getState().historyLoading['c1']).toBe(true);
    expect(useMessageStore.getState().historyLoading['c2']).toBeUndefined();
  });

  test('setHistoryError sets the error string for the given channelId only', () => {
    useMessageStore.getState().setHistoryError('c1', 'Failed to load');

    expect(useMessageStore.getState().historyError['c1']).toBe('Failed to load');
    expect(useMessageStore.getState().historyError['c2']).toBeUndefined();
  });

  test('setHasMore sets hasMore for the given channelId only', () => {
    useMessageStore.getState().setHasMore('c1', true);

    expect(useMessageStore.getState().hasMore['c1']).toBe(true);
    expect(useMessageStore.getState().hasMore['c2']).toBeUndefined();
  });

  test('setCursor sets the cursor for the given channelId only', () => {
    useMessageStore.getState().setCursor('c1', 'cursor-abc');

    expect(useMessageStore.getState().cursors['c1']).toBe('cursor-abc');
    expect(useMessageStore.getState().cursors['c2']).toBeUndefined();
  });
});
