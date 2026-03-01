import { describe, test, expect, beforeEach, vi } from 'vitest';
import { io } from 'socket.io-client';
import { useSocketStore } from '../store/socketStore';

vi.mock('socket.io-client');

function createFakeSocket() {
  const handlers: Record<string, Array<() => void>> = {};
  return {
    on: vi.fn().mockImplementation((event: string, handler: () => void) => {
      if (!handlers[event]) handlers[event] = [];
      handlers[event].push(handler);
    }),
    off: vi.fn(),
    disconnect: vi.fn(),
    _emit(event: string) {
      handlers[event]?.forEach((h) => h());
    },
  };
}

type FakeSocket = ReturnType<typeof createFakeSocket>;

describe('socketStore', () => {
  let fakeSocket: FakeSocket;

  beforeEach(() => {
    vi.clearAllMocks();
    fakeSocket = createFakeSocket();
    vi.mocked(io).mockReturnValue(fakeSocket as any);
    useSocketStore.setState({ socket: null, status: 'disconnected', reconnecting: false, hasConnected: false });
  });

  test('initial state has disconnected status and null socket', () => {
    const state = useSocketStore.getState();
    expect(state.status).toBe('disconnected');
    expect(state.socket).toBeNull();
  });

  test('sets status to connecting immediately when connect() is called', () => {
    useSocketStore.getState().connect('http://localhost:3001');
    expect(useSocketStore.getState().status).toBe('connecting');
  });

  test('sets status to connected when socket emits connect event', () => {
    useSocketStore.getState().connect('http://localhost:3001');
    fakeSocket._emit('connect');
    expect(useSocketStore.getState().status).toBe('connected');
    expect(useSocketStore.getState().socket).not.toBeNull();
  });

  test('disconnects the socket and resets to disconnected state when disconnect() is called', () => {
    useSocketStore.getState().connect('http://localhost:3001');
    fakeSocket._emit('connect');
    useSocketStore.getState().disconnect();
    expect(fakeSocket.disconnect).toHaveBeenCalled();
    expect(useSocketStore.getState().status).toBe('disconnected');
    expect(useSocketStore.getState().socket).toBeNull();
  });

  test('socketStore.connect() is idempotent — calling it twice does not create two sockets', () => {
    useSocketStore.getState().connect('http://localhost:3001');
    useSocketStore.getState().connect('http://localhost:3001');
    expect(io).toHaveBeenCalledTimes(1);
  });

  test('initial state has reconnecting: false and hasConnected: false', () => {
    const state = useSocketStore.getState();
    expect(state.reconnecting).toBe(false);
    expect(state.hasConnected).toBe(false);
  });

  test('sets hasConnected to true when the connect event fires', () => {
    useSocketStore.getState().connect('http://localhost:3001');
    fakeSocket._emit('connect');
    expect(useSocketStore.getState().hasConnected).toBe(true);
  });

  test('sets reconnecting to true when disconnect fires after a previous successful connection', () => {
    useSocketStore.getState().connect('http://localhost:3001');
    fakeSocket._emit('connect');
    fakeSocket._emit('disconnect');
    expect(useSocketStore.getState().reconnecting).toBe(true);
    expect(useSocketStore.getState().status).toBe('disconnected');
  });

  test('sets reconnecting to false when the socket reconnects', () => {
    useSocketStore.getState().connect('http://localhost:3001');
    fakeSocket._emit('connect');
    fakeSocket._emit('disconnect');
    fakeSocket._emit('connect');
    expect(useSocketStore.getState().reconnecting).toBe(false);
    expect(useSocketStore.getState().status).toBe('connected');
  });

  test('reconnecting stays false when disconnect fires before any successful connection', () => {
    useSocketStore.getState().connect('http://localhost:3001');
    fakeSocket._emit('disconnect');
    expect(useSocketStore.getState().reconnecting).toBe(false);
  });

  test('manual disconnect() call leaves reconnecting false when socket was never connected', () => {
    useSocketStore.getState().disconnect();
    expect(useSocketStore.getState().reconnecting).toBe(false);
  });
});
