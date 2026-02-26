import { useEffect, useRef } from 'react';
import { useMessageStore, type Message } from '../store/messageStore';

interface MessageListProps {
  channelId: string;
  onRetry?: () => void;
  onLoadMore?: () => void;
}

function isCollapsed(msg: Message, prev: Message | undefined): boolean {
  if (!prev) return false;
  if (prev.author.id !== msg.author.id) return false;
  return new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000;
}

export default function MessageList({ channelId, onRetry, onLoadMore }: MessageListProps) {
  const messages = useMessageStore((s) => s.messages[channelId]) ?? [];
  const isLoadingHistory = useMessageStore((s) => s.historyLoading[channelId] ?? false);
  const error = useMessageStore((s) => s.historyError[channelId] ?? null);
  const hasMore = useMessageStore((s) => s.hasMore[channelId] ?? false);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
  }, [messages]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (event.currentTarget.scrollTop === 0 && hasMore && !isLoadingHistory) {
      onLoadMore?.();
    }
  };

  return (
    <div
      role="log"
      aria-live="polite"
      style={{ flex: 1, overflowY: 'auto' }}
      onScroll={handleScroll}
    >
      {isLoadingHistory && (
        <div
          role="status"
          style={{
            textAlign: 'center',
            fontSize: 'var(--text-sm)',
            color: 'var(--color-neutral-400)',
            padding: 'var(--space-2)',
          }}
        >
          Loading older messages...
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            background: 'var(--color-error-50)',
            color: 'var(--color-error-500)',
            padding: 'var(--space-3)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <span>{error}</span>
          {onRetry && (
            <button onClick={onRetry} style={{ marginLeft: 'var(--space-2)' }}>
              Retry
            </button>
          )}
        </div>
      )}

      {messages.map((message: Message, index: number) => {
        const collapsed = isCollapsed(message, messages[index - 1]);
        return (
          <div
            key={message.id}
            data-collapsed={collapsed}
            style={{
              paddingTop: collapsed ? 'var(--space-1)' : 'var(--space-2)',
              paddingBottom: 'var(--space-1)',
              paddingLeft: 'var(--space-4)',
              paddingRight: 'var(--space-4)',
              display: 'flex',
              gap: 'var(--space-3)',
            }}
          >
            {!collapsed && (
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--color-neutral-300)',
                  flexShrink: 0,
                }}
              />
            )}
            {collapsed && <div style={{ width: '32px', flexShrink: 0 }} />}
            <div>
              {!collapsed && (
                <div>
                  <span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-semibold)', color: 'var(--color-neutral-900)' }}>
                    {message.author.displayName}
                  </span>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-neutral-400)', marginLeft: 'var(--space-2)' }}>
                    {new Date(message.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              )}
              <p style={{ fontSize: 'var(--text-base)', color: 'var(--color-neutral-800)', marginTop: 'var(--space-1)' }}>
                {message.content}
              </p>
            </div>
          </div>
        );
      })}

      <div ref={bottomRef} data-testid="scroll-anchor" />
    </div>
  );
}
