import { useEffect } from 'react';
import type { ChannelResponse } from '../api/channel';
import { useSocketStore } from '../store/socketStore';
import { useMessageStore, type Message } from '../store/messageStore';
import MessageList from './MessageList';
import MessageInput from './MessageInput';

interface MainContentProps {
  activeChannel: ChannelResponse | null;
}

export default function MainContent({ activeChannel }: MainContentProps) {
  const sendError = useMessageStore((s) => s.sendError);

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

    socket.on('message:new', msgHandler);
    socket.on('message:error', errorHandler);
    return () => {
      socket.off('message:new', msgHandler);
      socket.off('message:error', errorHandler);
    };
  }, [activeChannel?.id]);

  const handleSend = (content: string) => {
    const socket = useSocketStore.getState().socket;
    if (!socket || !activeChannel) return;
    socket.emit('message:send', { channelId: activeChannel.id, content });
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

      <MessageList channelId={activeChannel?.id ?? ''} />

      <MessageInput
        channelName={activeChannel?.name ?? ''}
        onSend={handleSend}
        sendError={sendError}
      />
    </main>
  );
}
