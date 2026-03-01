export default function MessageSkeleton() {
  return (
    <div
      style={{
        display: 'flex',
        gap: 'var(--space-3)',
        padding: 'var(--space-2) var(--space-4)',
      }}
    >
      <div
        data-testid="skeleton-avatar"
        className="skeleton-shimmer"
        style={{
          width: '32px',
          height: '32px',
          borderRadius: 'var(--radius-full)',
          background: 'var(--color-neutral-200)',
          flexShrink: 0,
        }}
      />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <div
          data-testid="skeleton-row"
          className="skeleton-shimmer"
          style={{
            background: 'var(--color-neutral-200)',
            borderRadius: 'var(--radius-sm)',
            height: '12px',
            width: '60%',
          }}
        />
        <div
          data-testid="skeleton-row"
          className="skeleton-shimmer"
          style={{
            background: 'var(--color-neutral-200)',
            borderRadius: 'var(--radius-sm)',
            height: '12px',
            width: '40%',
          }}
        />
      </div>
    </div>
  );
}
