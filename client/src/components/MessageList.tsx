import { useEffect, useRef, useState } from 'react';
import { useMessageStore, type Message } from '../store/messageStore';
import { formatTimestamp, formatAbsoluteTimestamp } from '../utils/formatTimestamp';
import { getInitials, getAvatarColor } from '../utils/avatar';
import AvatarPopover from './AvatarPopover';

interface MessageListProps {
  channelId: string;
  channelName?: string;
  onRetry?: () => void;
  onLoadMore?: () => void;
}

interface ActivePopover {
  authorId: string;
  displayName: string;
  anchorRef: React.RefObject<HTMLElement>;
}

function isCollapsed(msg: Message, prev: Message | undefined): boolean {
  if (!prev) return false;
  if (prev.author.id !== msg.author.id) return false;
  return new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000;
}

export default function MessageList({ channelId, channelName = '', onRetry, onLoadMore }: MessageListProps) {
  const messages = useMessageStore((s) => s.messages[channelId]) ?? [];
  const isLoadingHistory = useMessageStore((s) => s.historyLoading[channelId] ?? false);
  const error = useMessageStore((s) => s.historyError[channelId] ?? null);
  const hasMore = useMessageStore((s) => s.hasMore[channelId] ?? false);

  const [now, setNow] = useState(new Date());
  const [activePopover, setActivePopover] = useState<ActivePopover | null>(null);
  const lastAvatarButtonRef = useRef<HTMLButtonElement | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
  }, [messages]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (event.currentTarget.scrollTop === 0 && hasMore && !isLoadingHistory) {
      onLoadMore?.();
    }
  };

  function handleAvatarPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    // Stop propagation so AvatarPopover's outside-click handler does not fire
    // before the click handler can evaluate the toggle condition.
    event.stopPropagation();
  }

  function handleAvatarClick(
    event: React.MouseEvent<HTMLButtonElement>,
    author: Message['author']
  ) {
    if (activePopover?.authorId === author.id) {
      setActivePopover(null);
      return;
    }
    const buttonEl = event.currentTarget;
    lastAvatarButtonRef.current = buttonEl;
    const anchorRef: React.RefObject<HTMLElement> = { current: buttonEl };
    setActivePopover({ authorId: author.id, displayName: author.displayName, anchorRef });
  }

  function handlePopoverClose() {
    setActivePopover(null);
    lastAvatarButtonRef.current?.focus();
  }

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
              <button
                type="button"
                aria-label={`${message.author.displayName}'s avatar`}
                onPointerDown={handleAvatarPointerDown}
                onClick={(e) => handleAvatarClick(e, message.author)}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: 'var(--radius-full)',
                  background: getAvatarColor(message.author.displayName),
                  flexShrink: 0,
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  fontWeight: 'var(--font-semibold)',
                  fontSize: 'var(--text-xs)',
                }}
              >
                {getInitials(message.author.displayName)}
              </button>
            )}
            {collapsed && (
              <div
                data-testid="collapsed-spacer"
                style={{ width: '32px', flexShrink: 0 }}
              />
            )}
            <div>
              {!collapsed && (
                <div>
                  <span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-semibold)', color: 'var(--color-neutral-900)' }}>
                    {message.author.displayName}
                  </span>
                  <span data-testid="message-timestamp" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-neutral-400)', marginLeft: 'var(--space-2)' }}>
                    {formatTimestamp(message.createdAt, now)}
                  </span>
                </div>
              )}
              <p
                title={collapsed ? formatAbsoluteTimestamp(message.createdAt) : undefined}
                style={{ fontSize: 'var(--text-base)', color: 'var(--color-neutral-800)', marginTop: 'var(--space-1)' }}
              >
                {message.content}
              </p>
            </div>
          </div>
        );
      })}

      {messages.length === 0 && !isLoadingHistory && (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 'var(--space-2)',
            padding: 'var(--space-8)',
          }}
        >
          <p
            style={{
              fontSize: 'var(--text-md)',
              fontWeight: 'var(--font-medium)',
              color: 'var(--color-neutral-500)',
            }}
          >
            {`This is the beginning of #${channelName}`}
          </p>
          <p
            style={{
              fontSize: 'var(--text-sm)',
              color: 'var(--color-neutral-400)',
            }}
          >
            Send the first message
          </p>
        </div>
      )}

      <div ref={bottomRef} data-testid="scroll-anchor" />

      {activePopover && (
        <AvatarPopover
          displayName={activePopover.displayName}
          isOpen={true}
          onClose={handlePopoverClose}
          anchorRef={activePopover.anchorRef}
        />
      )}
    </div>
  );
}
