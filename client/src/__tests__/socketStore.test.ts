import { describe, test, expect, beforeEach, vi } from 'vitest';
import { useSocketStore } from '../store/socketStore';

vi.mock('socket.io-client');

describe('socketStore', () => {
  beforeEach(() => {
    useSocketStore.setState({ socket: null, status: 'disconnected' });
    vi.clearAllMocks();
  });

  test('initial state has disconnected status and null socket', () => {
    const state = useSocketStore.getState();
    expect(state.status).toBe('disconnected');
    expect(state.socket).toBeNull();
  });
});
