import { describe, test, expect, beforeEach } from 'vitest';
import { useTypingStore } from '../store/typingStore';

beforeEach(() => {
  useTypingStore.setState({ typing: {} });
});

describe('typingStore', () => {
  test('setTyping adds a user to the typing list for a channel', () => {
    useTypingStore.getState().setTyping('c1', { userId: 'u1', displayName: 'Alice' });
    expect(useTypingStore.getState().typing['c1']).toEqual([{ userId: 'u1', displayName: 'Alice' }]);
  });

  test('setTyping does not duplicate an existing user in the typing list', () => {
    useTypingStore.getState().setTyping('c1', { userId: 'u1', displayName: 'Alice' });
    useTypingStore.getState().setTyping('c1', { userId: 'u1', displayName: 'Alice' });
    expect(useTypingStore.getState().typing['c1']).toHaveLength(1);
  });

  test('clearTyping removes the specified user from the channel typing list', () => {
    useTypingStore.setState({
      typing: { c1: [{ userId: 'u1', displayName: 'Alice' }, { userId: 'u2', displayName: 'Bob' }] },
    });
    useTypingStore.getState().clearTyping('c1', 'u1');
    expect(useTypingStore.getState().typing['c1']).toHaveLength(1);
    expect(useTypingStore.getState().typing['c1'][0].userId).toBe('u2');
  });

  test('clearChannel empties the typing list for the given channel without affecting other channels', () => {
    useTypingStore.setState({
      typing: {
        c1: [{ userId: 'u1', displayName: 'Alice' }],
        c2: [{ userId: 'u2', displayName: 'Bob' }],
      },
    });
    useTypingStore.getState().clearChannel('c1');
    expect(useTypingStore.getState().typing['c1']).toHaveLength(0);
    expect(useTypingStore.getState().typing['c2']).toHaveLength(1);
  });

  test('clearTyping is a no-op when the userId is not in the channel typing list', () => {
    useTypingStore.setState({ typing: { c1: [{ userId: 'u1', displayName: 'Alice' }] } });
    useTypingStore.getState().clearTyping('c1', 'u999');
    expect(useTypingStore.getState().typing['c1']).toHaveLength(1);
    expect(useTypingStore.getState().typing['c1'][0].userId).toBe('u1');
  });

  test('clearChannel is a no-op when the channel has no typing entries', () => {
    useTypingStore.getState().clearChannel('nonexistent');
    expect(useTypingStore.getState().typing['nonexistent']).toHaveLength(0);
  });
});
