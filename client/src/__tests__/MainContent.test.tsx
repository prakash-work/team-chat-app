import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MainContent from '../components/MainContent';
import { useSocketStore } from '../store/socketStore';
import { useMessageStore } from '../store/messageStore';
import { useTypingStore } from '../store/typingStore';
import { useAuthStore } from '../store/authStore';
import { useChannelStore } from '../store/channelStore';
import { getChannelMessages } from '../api/channel';

vi.mock('socket.io-client');
vi.mock('../api/channel');

const mockChannel = {
  id: 'c1',
  name: 'general',
  description: null,
  isDefault: true,
  createdAt: '2024-01-01T00:00:00.000Z',
  unreadCount: 0,
};

const mockChannel2 = {
  id: 'c2',
  name: 'random',
  description: null,
  isDefault: false,
  createdAt: '2024-01-01T00:00:00.000Z',
  unreadCount: 0,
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
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('1024'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    useSocketStore.setState({ socket: null, status: 'disconnected', reconnecting: false, hasConnected: false });
    useMessageStore.setState({
      messages: {},
      sendError: null,
      cursors: {},
      hasMore: {},
      historyLoading: {},
      historyError: {},
    });
    useTypingStore.setState({ typing: {} });
    useAuthStore.setState({ currentUserId: 'test-user' });
    useChannelStore.setState({ channels: [], isLoading: false, error: null, unreadCounts: {} });
    vi.mocked(getChannelMessages).mockResolvedValue({ messages: [], hasMore: false, nextCursor: null });
  });

  test('renders without crash when onMenuClick prop is not provided', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    render(<MainContent activeChannel={mockChannel} />);
    // Hamburger button renders; clicking it without onMenuClick should not throw
    const hamburger = screen.getByRole('button', { name: /open sidebar/i });
    expect(hamburger).toBeInTheDocument();
    // Should not throw
    await user.click(hamburger);
  });

  test('renders hamburger button when not at desktop width', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    render(<MainContent activeChannel={mockChannel} onMenuClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: /open sidebar/i })).toBeInTheDocument();
  });

  test('does not render hamburger button at desktop width', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('1024'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    render(<MainContent activeChannel={mockChannel} onMenuClick={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /open sidebar/i })).toBeNull();
  });

  test('channel name span has ellipsis overflow styles', () => {
    const longNameChannel = { ...mockChannel, name: 'this-is-a-very-long-channel-name-that-will-overflow' };
    render(<MainContent activeChannel={longNameChannel} />);
    const el = screen.getByTestId('channel-name');
    expect(el.style.overflow).toBe('hidden');
    expect(el.style.textOverflow).toBe('ellipsis');
    expect(el.style.whiteSpace).toBe('nowrap');
  });

  test('long channel name is rendered as text content (not truncated in DOM)', () => {
    const longNameChannel = { ...mockChannel, name: 'this-is-a-very-long-channel-name-that-will-overflow' };
    render(<MainContent activeChannel={longNameChannel} />);
    expect(screen.getByTestId('channel-name')).toHaveTextContent('this-is-a-very-long-channel-name-that-will-overflow');
  });

  test('clicking hamburger button calls onMenuClick', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    const onMenuClick = vi.fn();
    render(<MainContent activeChannel={mockChannel} onMenuClick={onMenuClick} />);
    await user.click(screen.getByRole('button', { name: /open sidebar/i }));
    expect(onMenuClick).toHaveBeenCalledOnce();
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

  describe('message history fetch', () => {
    test('calls getChannelMessages when mounted with an activeChannel', async () => {
      render(<MainContent activeChannel={mockChannel} />);

      await waitFor(() => expect(vi.mocked(getChannelMessages)).toHaveBeenCalledWith('c1', { limit: 50 }));
    });

    test('sets messages in messageStore after successful history fetch', async () => {
      const historyMessages = [
        { id: 'm1', channelId: 'c1', content: 'History 1', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
        { id: 'm2', channelId: 'c1', content: 'History 2', createdAt: '2024-01-01T00:01:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
      ];
      vi.mocked(getChannelMessages).mockResolvedValue({ messages: historyMessages, hasMore: false, nextCursor: null });

      render(<MainContent activeChannel={mockChannel} />);

      await waitFor(() => expect(useMessageStore.getState().messages['c1']).toHaveLength(2));
    });

    test('sets historyLoading to false after fetch completes', async () => {
      render(<MainContent activeChannel={mockChannel} />);

      await waitFor(() => expect(useMessageStore.getState().historyLoading['c1']).toBe(false));
    });

    test('calls getChannelMessages again when activeChannel.id changes', async () => {
      vi.mocked(getChannelMessages)
        .mockResolvedValueOnce({ messages: [], hasMore: false, nextCursor: null })
        .mockResolvedValueOnce({ messages: [], hasMore: false, nextCursor: null });

      const { rerender } = render(<MainContent activeChannel={mockChannel} />);
      await waitFor(() => expect(vi.mocked(getChannelMessages)).toHaveBeenCalledWith('c1', { limit: 50 }));

      rerender(<MainContent activeChannel={mockChannel2} />);
      await waitFor(() => expect(vi.mocked(getChannelMessages)).toHaveBeenCalledWith('c2', { limit: 50 }));

      expect(vi.mocked(getChannelMessages)).toHaveBeenCalledTimes(2);
    });

    test('does not call getChannelMessages when activeChannel is null', async () => {
      render(<MainContent activeChannel={null} />);

      await new Promise((r) => setTimeout(r, 50));

      expect(vi.mocked(getChannelMessages)).not.toHaveBeenCalled();
    });

    test('switching channels loads new channel history and preserves existing channel history in store', async () => {
      const c1Messages = [
        { id: 'm1', channelId: 'c1', content: 'C1 Msg', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
      ];
      const c2Messages = [
        { id: 'm2', channelId: 'c2', content: 'C2 Msg', createdAt: '2024-01-01T00:01:00.000Z', author: { id: 'u2', displayName: 'Bob' } },
      ];

      vi.mocked(getChannelMessages)
        .mockResolvedValueOnce({ messages: c1Messages, hasMore: false, nextCursor: null })
        .mockResolvedValueOnce({ messages: c2Messages, hasMore: false, nextCursor: null });

      const { rerender } = render(<MainContent activeChannel={mockChannel} />);
      await waitFor(() => expect(useMessageStore.getState().messages['c1']).toHaveLength(1));

      rerender(<MainContent activeChannel={mockChannel2} />);
      await waitFor(() => expect(useMessageStore.getState().messages['c2']).toHaveLength(1));

      // c1 messages should still be intact
      expect(useMessageStore.getState().messages['c1']).toHaveLength(1);
      expect(useMessageStore.getState().messages['c1'][0].id).toBe('m1');
      expect(useMessageStore.getState().messages['c2'][0].id).toBe('m2');
    });

    test('sets historyError when getChannelMessages fetch fails', async () => {
      vi.mocked(getChannelMessages).mockRejectedValue(
        Object.assign(new Error('Network error'), { status: 500 })
      );

      render(<MainContent activeChannel={mockChannel} />);

      await waitFor(() => expect(useMessageStore.getState().historyError['c1']).toBe('Network error'));
      expect(useMessageStore.getState().historyLoading['c1']).toBe(false);
    });
  });

  test('shows the reconnection banner at the top of main content when socket disconnects after a prior connection', () => {
    useSocketStore.setState({ status: 'disconnected', reconnecting: true, hasConnected: true, socket: null });
    render(<MainContent activeChannel={mockChannel} />);
    expect(screen.getByText('Connection lost. Reconnecting...')).toBeInTheDocument();
  });

  test('send button is disabled when socket status is not connected', () => {
    useSocketStore.setState({ status: 'disconnected', reconnecting: false, hasConnected: false, socket: null });
    render(<MainContent activeChannel={mockChannel} />);
    const sendButton = screen.getByRole('button', { name: /send/i });
    expect(sendButton).toBeDisabled();
  });

  describe('typing indicator socket events', () => {
    test('sets typing entry in typingStore when typing:start socket event is received', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

      render(<MainContent activeChannel={mockChannel} />);

      fakeSocket._emit('typing:start', { channelId: 'c1', userId: 'u2', displayName: 'Bob' });

      expect(useTypingStore.getState().typing['c1']).toEqual([{ userId: 'u2', displayName: 'Bob' }]);
    });

    test('removes typing entry from typingStore when typing:stop socket event is received', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });
      useTypingStore.setState({ typing: { c1: [{ userId: 'u2', displayName: 'Bob' }] } });

      render(<MainContent activeChannel={mockChannel} />);

      fakeSocket._emit('typing:stop', { channelId: 'c1', userId: 'u2' });

      expect(useTypingStore.getState().typing['c1']).toHaveLength(0);
    });

    test('clears typing entries for the active channel when the socket disconnects', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });
      useTypingStore.setState({ typing: { c1: [{ userId: 'u2', displayName: 'Bob' }] } });

      render(<MainContent activeChannel={mockChannel} />);

      fakeSocket._emit('disconnect');

      expect(useTypingStore.getState().typing['c1']).toHaveLength(0);
    });

    test('emits typing:start on socket when MessageInput calls onTypingStart', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

      render(<MainContent activeChannel={mockChannel} />);

      fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: 'H' } });

      expect(fakeSocket.emit).toHaveBeenCalledWith('typing:start', { channelId: 'c1' });
    });

    test('renders TypingIndicator between the message list and the message input', () => {
      const fakeSocket = createFakeSocket();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

      render(<MainContent activeChannel={mockChannel} />);

      expect(screen.getByTestId('typing-indicator')).toBeInTheDocument();
    });
  });
});

describe('empty state channelName wiring', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('1024'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    useMessageStore.setState({ messages: [], isLoading: false, historyLoading: {}, hasMore: false, sendError: null });
    vi.mocked(getChannelMessages).mockResolvedValue({ messages: [], hasMore: false });
  });

  test('passes channelName to MessageList so empty state shows the correct channel name', async () => {
    const fakeSocket = createFakeSocket();
    useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });

    render(<MainContent activeChannel={mockChannel} />);

    await waitFor(() => {
      expect(screen.getByText('This is the beginning of #general')).toBeInTheDocument();
    });
  });
});

describe('unread count increment', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('1024'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
  });

  test('increments unreadCounts for a non-active channel when message:new arrives', () => {
    const fakeSocket = createFakeSocket();
    useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });
    useChannelStore.setState({ channels: [], isLoading: false, error: null, unreadCounts: { c2: 1 } });

    render(<MainContent activeChannel={mockChannel} />);

    fakeSocket._emit('message:new', {
      id: 'm1',
      channelId: 'c2',
      content: 'hi',
      createdAt: '2026-01-01T00:00:00Z',
      author: { id: 'u1', displayName: 'Bob' },
    });

    expect(useChannelStore.getState().unreadCounts['c2']).toBe(2);
  });

  test('does not increment unreadCounts for the active channel when message:new arrives', () => {
    const fakeSocket = createFakeSocket();
    useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });
    useChannelStore.setState({ channels: [], isLoading: false, error: null, unreadCounts: { c1: 0 } });

    render(<MainContent activeChannel={mockChannel} />);

    fakeSocket._emit('message:new', {
      id: 'm1',
      channelId: 'c1',
      content: 'hi',
      createdAt: '2026-01-01T00:00:00Z',
      author: { id: 'u1', displayName: 'Bob' },
    });

    expect(useChannelStore.getState().unreadCounts['c1']).toBe(0);
  });
});

describe('getChannelMessages API', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  test('getChannelMessages fetches the correct URL with limit and no cursor', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ messages: [], hasMore: false, nextCursor: null }),
    } as Response);

    const { getChannelMessages: realGetChannelMessages } = await vi.importActual<typeof import('../api/channel')>('../api/channel');
    await realGetChannelMessages('c1', { limit: 50 });

    expect(fetch).toHaveBeenCalledWith(
      '/api/channels/c1/messages?limit=50',
      { credentials: 'include' }
    );
  });

  test('getChannelMessages appends before param when cursor is provided', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ messages: [], hasMore: false, nextCursor: null }),
    } as Response);

    const { getChannelMessages: realGetChannelMessages } = await vi.importActual<typeof import('../api/channel')>('../api/channel');
    await realGetChannelMessages('c1', { limit: 50, before: 'msg-id-123' });

    expect(fetch).toHaveBeenCalledWith(
      '/api/channels/c1/messages?limit=50&before=msg-id-123',
      { credentials: 'include' }
    );
  });

  test('getChannelMessages throws when response is not ok', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 403,
      json: () => Promise.resolve({ error: { message: 'Forbidden' } }),
    } as Response);

    const { getChannelMessages: realGetChannelMessages } = await vi.importActual<typeof import('../api/channel')>('../api/channel');

    await expect(realGetChannelMessages('c1', { limit: 50 })).rejects.toMatchObject({ status: 403 });
  });
});
