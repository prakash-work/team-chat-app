import { useEffect, useRef } from 'react';
import { getInitials, getAvatarColor } from '../utils/avatar';

interface AvatarPopoverProps {
  displayName: string;
  isOpen: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement>;
}

export default function AvatarPopover({ displayName, isOpen, onClose, anchorRef: _anchorRef }: AvatarPopoverProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (dialogRef.current && !dialogRef.current.contains(event.target as Node)) {
        onClose();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const avatarColor = getAvatarColor(displayName);
  const initials = getInitials(displayName);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-label={displayName}
      style={{
        background: 'var(--color-surface-raised)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-md)',
        padding: 'var(--space-4)',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        // Opacity transition: prefers-reduced-motion overrides this via CSS media query
        transition: 'opacity 150ms ease-out',
      }}
    >
      <div
        data-testid="popover-avatar"
        style={{
          width: '40px',
          height: '40px',
          borderRadius: 'var(--radius-full)',
          background: avatarColor,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#ffffff',
          fontWeight: 'var(--font-semibold)',
          flexShrink: 0,
        }}
      >
        {initials}
      </div>
      <span
        data-testid="popover-display-name"
        style={{
          fontSize: 'var(--text-md)',
          fontWeight: 'var(--font-semibold)',
          color: 'var(--color-neutral-900)',
        }}
      >
        {displayName}
      </span>
    </div>
  );
}
