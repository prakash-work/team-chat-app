import { useEffect } from 'react';
import type { ChannelResponse } from '../api/channel';
import { getChannelMessages } from '../api/channel';
import { useSocketStore } from '../store/socketStore';
import { useMessageStore, type Message } from '../store/messageStore';
import { useTypingStore } from '../store/typingStore';
import { useAuthStore } from '../store/authStore';
import MessageList from './MessageList';
import MessageInput from './MessageInput';
import TypingIndicator from './TypingIndicator';

interface MainContentProps {
  activeChannel: ChannelResponse | null;
}

export default function MainContent({ activeChannel }: MainContentProps) {
  const sendError = useMessageStore((s) => s.sendError);
  const status = useSocketStore((s) => s.status);
  const currentUserId = useAuthStore((s) => s.currentUserId);

  useEffect(() => {
    const socket = useSocketStore.getState().socket;
    if (!socket || !activeChannel) return;

    const msgHandler = (msg: Message) => {
      useMessageStore.getState().addMessage(msg);
      useMessageStore.getState().setSendError(null);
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
      <div
        style={{
          height: '56px',
          minHeight: '56px',
          borderBottom: '1px solid var(--color-neutral-200)',
          padding: '0 var(--space-4)',
          display: 'flex',
          alignItems: 'center',
        }}
      >
        {activeChannel && (
          <span
            style={{
              fontSize: 'var(--text-md)',
              fontWeight: 'var(--font-semibold)',
              color: 'var(--color-neutral-900)',
            }}
          >
            {activeChannel.name}
          </span>
        )}
      </div>

      <MessageList
        channelId={activeChannel?.id ?? ''}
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
      />
    </main>
  );
}
