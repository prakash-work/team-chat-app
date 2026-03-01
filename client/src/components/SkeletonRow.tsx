export default function SkeletonRow() {
  return (
    <div
      data-testid="skeleton-row"
      className="skeleton-shimmer"
      style={{
        background: 'var(--color-neutral-200)',
        borderRadius: 'var(--radius-sm)',
        height: '20px',
        width: '100%',
      }}
    />
  );
}
