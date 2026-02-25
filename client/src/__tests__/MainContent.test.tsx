import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import MainContent from '../components/MainContent';
import { useSocketStore } from '../store/socketStore';
import { useMessageStore } from '../store/messageStore';

vi.mock('socket.io-client');

const mockChannel = {
  id: 'c1',
  name: 'general',
  description: null,
  isDefault: true,
  createdAt: '2024-01-01T00:00:00.000Z',
};

function createFakeSocket() {
  const handlers: Record<string, Array<(data?: unknown) => void>> = {};
  return {
    emit: vi.fn(),
    on: vi.fn().mockImplementation((event: string, handler: (data?: unknown) => void) => {
      if (!handlers[event]) handlers[event] = [];
      handlers[event].push(handler);
    }),
    off: vi.fn(),
    disconnect: vi.fn(),
    _emit(event: string, data?: unknown) {
      handlers[event]?.forEach((h) => h(data));
    },
  };
}

describe('MainContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSocketStore.setState({ socket: null, status: 'disconnected' });
    useMessageStore.setState({ messages: {}, sendError: null });
  });

  test('displays the active channel name in the header', () => {
    render(<MainContent activeChannel={mockChannel} />);
    expect(screen.getByText('general')).toBeInTheDocument();
  });

  test('renders a message composer placeholder', () => {
    render(<MainContent activeChannel={mockChannel} />);
    const composer = screen.getByPlaceholderText(/message #general/i);
    expect(composer).toBeInTheDocument();
  });

  test('uses main element for accessibility', () => {
    render(<MainContent activeChannel={mockChannel} />);
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  test('renders gracefully when activeChannel is null', () => {
    render(<MainContent activeChannel={null} />);
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  describe('socket wiring', () => {
    test('registers message:new listener on socket when mounted with an active channel', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

      render(<MainContent activeChannel={mockChannel} />);

      expect(fakeSocket.on).toHaveBeenCalledWith('message:new', expect.any(Function));
    });

    test('removes message:new listener when component unmounts', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

      const { unmount } = render(<MainContent activeChannel={mockChannel} />);
      unmount();

      expect(fakeSocket.off).toHaveBeenCalledWith('message:new', expect.any(Function));
    });

    test('calls addMessage on messageStore when message:new is received', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

      render(<MainContent activeChannel={mockChannel} />);

      const incomingMsg = {
        id: 'm1',
        channelId: 'c1',
        content: 'Live msg',
        createdAt: '2024-01-01T00:00:00.000Z',
        author: { id: 'u1', displayName: 'Alice' },
      };
      fakeSocket._emit('message:new', incomingMsg);

      expect(useMessageStore.getState().messages['c1']).toHaveLength(1);
      expect(useMessageStore.getState().messages['c1'][0].content).toBe('Live msg');
    });

    test('clears sendError in messageStore when message:new is received', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });
      useMessageStore.setState({ messages: {}, sendError: 'Previous error' });

      render(<MainContent activeChannel={mockChannel} />);

      fakeSocket._emit('message:new', {
        id: 'm1',
        channelId: 'c1',
        content: 'New msg',
        createdAt: '2024-01-01T00:00:00.000Z',
        author: { id: 'u1', displayName: 'Alice' },
      });

      expect(useMessageStore.getState().sendError).toBeNull();
    });

    test('renders MessageList and MessageInput instead of bare placeholders', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

      render(<MainContent activeChannel={mockChannel} />);

      expect(screen.getByRole('log')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Message #general')).toBeInTheDocument();
    });

    test('sets sendError in messageStore when message:error is received', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

      render(<MainContent activeChannel={mockChannel} />);

      fakeSocket._emit('message:error', { message: 'Content cannot be empty' });

      expect(useMessageStore.getState().sendError).toBe('Content cannot be empty');
    });

    test('removes message:error listener when component unmounts', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

      const { unmount } = render(<MainContent activeChannel={mockChannel} />);
      unmount();

      expect(fakeSocket.off).toHaveBeenCalledWith('message:error', expect.any(Function));
    });
  });
});
