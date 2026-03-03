import { useTypingStore } from '../store/typingStore';

interface TypingIndicatorProps {
  channelId: string;
  currentUserId: string;
}

const EMPTY: { userId: string; displayName: string }[] = [];

function getTypingText(others: { userId: string; displayName: string }[]): string {
  if (others.length === 0) return '';
  if (others.length === 1) return `${others[0].displayName} is typing...`;
  if (others.length === 2) return `${others[0].displayName} and ${others[1].displayName} are typing...`;
  return 'Several people are typing...';
}

export default function TypingIndicator({ channelId, currentUserId }: TypingIndicatorProps) {
  const allTyping = useTypingStore((s) => s.typing[channelId] ?? EMPTY);
  const others = allTyping.filter((e) => e.userId !== currentUserId);

  return (
    <div
      data-testid="typing-indicator"
      style={{
        fontSize: 'var(--text-xs)',
        color: 'var(--color-neutral-500)',
        paddingTop: 'var(--space-2)',
        paddingBottom: 'var(--space-2)',
        paddingLeft: 'var(--space-4)',
        paddingRight: 'var(--space-4)',
        minHeight: '20px',
      }}
    >
      {getTypingText(others)}
    </div>
  );
}
