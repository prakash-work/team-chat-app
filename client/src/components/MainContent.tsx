import { useEffect, useState } from 'react';
import type { ChannelResponse } from '../api/channel';
import { Menu } from 'lucide-react';
import { getChannelMessages } from '../api/channel';
import { useSocketStore } from '../store/socketStore';
import { useMessageStore, type Message } from '../store/messageStore';
import { useTypingStore } from '../store/typingStore';
import { useAuthStore } from '../store/authStore';
import { useChannelStore } from '../store/channelStore';
import MessageList from './MessageList';
import MessageInput from './MessageInput';
import TypingIndicator from './TypingIndicator';
import ReconnectionBanner from './ReconnectionBanner';

interface MainContentProps {
  activeChannel: ChannelResponse | null;
  onMenuClick?: () => void;
}

export default function MainContent({ activeChannel, onMenuClick }: MainContentProps) {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    setIsDesktop(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  const sendError = useMessageStore((s) => s.sendError);
  const status = useSocketStore((s) => s.status);
  const currentUserId = useAuthStore((s) => s.currentUserId);

  useEffect(() => {
    const socket = useSocketStore.getState().socket;
    if (!socket || !activeChannel) return;

    const msgHandler = (msg: Message) => {
      useMessageStore.getState().addMessage(msg);
      useMessageStore.getState().setSendError(null);
      if (msg.channelId !== activeChannel?.id) {
        useChannelStore.getState().incrementUnread(msg.channelId);
      }
    };

    const errorHandler = (err: { message: string }) => {
      useMessageStore.getState().setSendError(err.message);
    };

    const typingStartHandler = ({ channelId, userId, displayName }: { channelId: string; userId: string; displayName: string }) => {
      useTypingStore.getState().setTyping(channelId, { userId, displayName });
    };

    const typingStopHandler = ({ channelId, userId }: { channelId: string; userId: string }) => {
      useTypingStore.getState().clearTyping(channelId, userId);
    };

    const disconnectHandler = () => {
      if (activeChannel) {
        useTypingStore.getState().clearChannel(activeChannel.id);
      }
    };

    socket.on('message:new', msgHandler);
    socket.on('message:error', errorHandler);
    socket.on('typing:start', typingStartHandler);
    socket.on('typing:stop', typingStopHandler);
    socket.on('disconnect', disconnectHandler);
    return () => {
      socket.off('message:new', msgHandler);
      socket.off('message:error', errorHandler);
      socket.off('typing:start', typingStartHandler);
      socket.off('typing:stop', typingStopHandler);
      socket.off('disconnect', disconnectHandler);
    };
  }, [activeChannel?.id, status]);

  useEffect(() => {
    if (!activeChannel) return;
    fetchHistory(activeChannel.id);
  }, [activeChannel?.id]);

  async function fetchHistory(channelId: string) {
    const store = useMessageStore.getState();
    store.setHistoryLoading(channelId, true);
    store.setHistoryError(channelId, null);
    try {
      const { messages, hasMore, nextCursor } = await getChannelMessages(channelId, { limit: 50 });
      useMessageStore.getState().setMessages(channelId, messages as Message[]);
      useMessageStore.getState().setHasMore(channelId, hasMore);
      useMessageStore.getState().setCursor(channelId, nextCursor);
    } catch (err) {
      useMessageStore.getState().setHistoryError(channelId, (err as Error).message);
    } finally {
      useMessageStore.getState().setHistoryLoading(channelId, false);
    }
  }

  const handleSend = (content: string) => {
    const socket = useSocketStore.getState().socket;
    if (!socket || !activeChannel) return;
    socket.emit('message:send', { channelId: activeChannel.id, content });
  };

  const handleTypingStart = () => {
    const socket = useSocketStore.getState().socket;
    if (!socket || !activeChannel) return;
    socket.emit('typing:start', { channelId: activeChannel.id });
  };

  const handleTypingStop = () => {
    const socket = useSocketStore.getState().socket;
    if (!socket || !activeChannel) return;
    socket.emit('typing:stop', { channelId: activeChannel.id });
  };

  const handleRetry = () => {
    if (!activeChannel) return;
    fetchHistory(activeChannel.id);
  };

  const handleLoadMore = async () => {
    if (!activeChannel) return;
    const store = useMessageStore.getState();
    const { hasMore, historyLoading, cursors } = store;
    if (!hasMore[activeChannel.id] || historyLoading[activeChannel.id]) return;

    store.setHistoryLoading(activeChannel.id, true);
    try {
      const { messages, hasMore: newHasMore, nextCursor } = await getChannelMessages(activeChannel.id, {
        limit: 50,
        before: cursors[activeChannel.id] ?? undefined,
      });
      useMessageStore.getState().prependMessages(activeChannel.id, messages as Message[]);
      useMessageStore.getState().setHasMore(activeChannel.id, newHasMore);
      useMessageStore.getState().setCursor(activeChannel.id, nextCursor);
    } catch (err) {
      useMessageStore.getState().setHistoryError(activeChannel.id, (err as Error).message);
    } finally {
      useMessageStore.getState().setHistoryLoading(activeChannel.id, false);
    }
  };

  return (
    <main
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--color-surface)',
        overflow: 'hidden',
      }}
    >
      <ReconnectionBanner />
      <div
        style={{
          height: '56px',
          minHeight: '56px',
          borderBottom: '1px solid var(--color-neutral-200)',
          padding: '0 var(--space-4)',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
        }}
      >
        {!isDesktop && (
          <button
            type="button"
            aria-label="Open sidebar"
            onClick={onMenuClick}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-neutral-600)',
              minWidth: '44px',
              minHeight: '44px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Menu size={24} />
          </button>
        )}
        {activeChannel && (
          <span
            data-testid="channel-name"
            style={{
              fontSize: 'var(--text-md)',
              fontWeight: 'var(--font-semibold)',
              color: 'var(--color-neutral-900)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              flex: 1,
              minWidth: 0,
            }}
          >
            {activeChannel.name}
          </span>
        )}
      </div>

      <MessageList
        channelId={activeChannel?.id ?? ''}
        channelName={activeChannel?.name ?? ''}
        onRetry={handleRetry}
        onLoadMore={handleLoadMore}
      />

      <TypingIndicator
        channelId={activeChannel?.id ?? ''}
        currentUserId={currentUserId}
      />

      <MessageInput
        channelName={activeChannel?.name ?? ''}
        onSend={handleSend}
        sendError={sendError}
        onTypingStart={handleTypingStart}
        onTypingStop={handleTypingStop}
        isConnected={status === 'connected'}
      />
    </main>
  );
}
