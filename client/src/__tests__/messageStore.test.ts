import { describe, test, expect, beforeEach } from 'vitest';
import { useMessageStore } from '../store/messageStore';

describe('messageStore', () => {
  beforeEach(() => {
    useMessageStore.setState({ messages: {}, sendError: null });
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
});
