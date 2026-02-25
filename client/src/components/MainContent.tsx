import type { ChannelResponse } from '../api/channel';

interface MainContentProps {
  activeChannel: ChannelResponse | null;
}

export default function MainContent({ activeChannel }: MainContentProps) {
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

      <div
        role="log"
        aria-live="polite"
        style={{ flex: 1, overflowY: 'auto' }}
      />

      <div
        style={{
          borderTop: '1px solid var(--color-neutral-200)',
          padding: 'var(--space-3)',
        }}
      >
        <textarea
          placeholder={`Message #${activeChannel?.name ?? ''}`}
          style={{
            width: '100%',
            minHeight: '40px',
            fontSize: 'var(--text-base)',
            border: '1px solid var(--color-neutral-200)',
            borderRadius: 'var(--radius-sm)',
            padding: 'var(--space-2)',
            resize: 'none',
            boxSizing: 'border-box',
          }}
        />
      </div>
    </main>
  );
}
