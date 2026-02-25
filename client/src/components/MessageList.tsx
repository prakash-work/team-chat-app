import { useMessageStore, type Message } from '../store/messageStore';

interface MessageListProps {
  channelId: string;
}

export default function MessageList({ channelId }: MessageListProps) {
  const messages = useMessageStore((s) => s.messages[channelId]) ?? [];

  return (
    <div role="log" aria-live="polite" style={{ flex: 1, overflowY: 'auto' }}>
      {messages.map((message: Message) => (
        <div key={message.id} style={{ padding: 'var(--space-2) var(--space-4)', display: 'flex', gap: 'var(--space-3)' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: 'var(--radius-full)',
              background: 'var(--color-neutral-300)',
              flexShrink: 0,
            }}
          />
          <div>
            <div>
              <span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-semibold)', color: 'var(--color-neutral-900)' }}>
                {message.author.displayName}
              </span>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-neutral-400)', marginLeft: 'var(--space-2)' }}>
                {new Date(message.createdAt).toLocaleTimeString()}
              </span>
            </div>
            <p style={{ fontSize: 'var(--text-base)', color: 'var(--color-neutral-800)', marginTop: 'var(--space-1)' }}>
              {message.content}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
