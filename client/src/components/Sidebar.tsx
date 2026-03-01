import { useState, useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import type { ChannelResponse } from '../api/channel';
import ThemeToggle from './ThemeToggle';
import { useAuthStore } from '../store/authStore';
import { useSocketStore } from '../store/socketStore';
import { getInitials, getAvatarColor } from '../utils/avatar';
import SkeletonRow from './SkeletonRow';

interface SidebarProps {
  teamName: string;
  channels: ChannelResponse[];
  activeChannelId: string | null;
  onChannelSelect: (id: string) => void;
  onNewChannel: () => void;
  unreadCounts: Record<string, number>;
  isSidebarOpen?: boolean;
  onClose?: () => void;
  isLoading?: boolean;
}

const FOCUSABLE_SELECTOR = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export default function Sidebar({ teamName, channels, activeChannelId, onChannelSelect, onNewChannel, unreadCounts = {}, isSidebarOpen = false, onClose, isLoading = false }: SidebarProps) {
  const [isDesktop, setIsDesktop] = useState(false);
  const [isTablet, setIsTablet] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const displayName = useAuthStore((s) => s.displayName);
  const status = useSocketStore((s) => s.status);

  useEffect(() => {
    if (!isSidebarOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose?.();
        return;
      }

      if (event.key === 'Tab' && navRef.current) {
        const focusable = Array.from(
          navRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusable.length === 0) return;

        const firstEl = focusable[0];
        const lastEl = focusable[focusable.length - 1];

        if (!event.shiftKey && document.activeElement === lastEl) {
          event.preventDefault();
          firstEl.focus();
        } else if (event.shiftKey && document.activeElement === firstEl) {
          event.preventDefault();
          lastEl.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSidebarOpen, onClose]);

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    const tabletQuery = window.matchMedia('(min-width: 768px)');
    setIsDesktop(desktopQuery.matches);
    setIsTablet(tabletQuery.matches && !desktopQuery.matches);

    const desktopHandler = (e: MediaQueryListEvent) => {
      setIsDesktop(e.matches);
      setIsTablet(tabletQuery.matches && !e.matches);
    };
    const tabletHandler = (e: MediaQueryListEvent) => {
      setIsTablet(e.matches && !desktopQuery.matches);
    };

    desktopQuery.addEventListener('change', desktopHandler);
    tabletQuery.addEventListener('change', tabletHandler);
    return () => {
      desktopQuery.removeEventListener('change', desktopHandler);
      tabletQuery.removeEventListener('change', tabletHandler);
    };
  }, []);

  // Width for overlay: tablet=280px, mobile=100vw
  const overlayWidth = isTablet ? '280px' : '100vw';

  const navStyle = isDesktop
    ? {
        position: 'static' as const,
        width: '240px',
        minWidth: '240px',
        background: 'var(--color-surface-sunken)',
        display: 'flex',
        flexDirection: 'column' as const,
        height: '100%',
        overflow: 'hidden',
      }
    : {
        position: 'fixed' as const,
        top: 0,
        left: 0,
        width: overlayWidth,
        height: '100vh',
        zIndex: 50,
        background: 'var(--color-surface-sunken)',
        display: 'flex',
        flexDirection: 'column' as const,
        overflow: 'hidden',
        // prefers-reduced-motion: reduce disables this transition via CSS @media rule in global stylesheet
        transition: 'transform 200ms ease-out',
        transform: isSidebarOpen ? 'translateX(0)' : 'translateX(-100%)',
      };

  return (
    <>
      {!isDesktop && isSidebarOpen && (
        <div
          data-testid="sidebar-backdrop"
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--color-overlay)',
            zIndex: 49,
          }}
        />
      )}
      <nav
        ref={navRef}
        data-sidebar-open={String(isSidebarOpen)}
        style={navStyle}
      >
      <div
        style={{
          padding: 'var(--space-4)',
          fontWeight: 'var(--font-semibold)',
          fontSize: 'var(--text-lg)',
          color: 'var(--color-neutral-900)',
          borderBottom: '1px solid var(--color-neutral-200)',
        }}
      >
        {teamName}
      </div>

      <div style={{ padding: 'var(--space-2) var(--space-3)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-semibold)', color: 'var(--color-neutral-600)' }}>
          Channels
        </span>
        <button
          aria-label="New Channel"
          onClick={onNewChannel}
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--color-neutral-600)',
            minWidth: '44px',
            minHeight: '44px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <Plus size={16} />
        </button>
      </div>

      <div
        role="listbox"
        aria-label="Channels"
        style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-2) 0' }}
      >
        {isLoading && (
          <div style={{ padding: 'var(--space-2) var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonRow key={i} />
            ))}
          </div>
        )}
        {!isLoading && channels.length === 0 && (
          <p
            style={{
              textAlign: 'center',
              fontSize: 'var(--text-sm)',
              color: 'var(--color-neutral-400)',
              padding: 'var(--space-4)',
            }}
          >
            No channels yet
          </p>
        )}
        {channels.map((channel) => {
          const isActive = channel.id === activeChannelId;
          return (
            <div
              key={channel.id}
              role="option"
              aria-selected={isActive}
              tabIndex={0}
              onClick={() => onChannelSelect(channel.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                minHeight: '44px',
                padding: 'var(--space-2) var(--space-3)',
                cursor: 'pointer',
                background: isActive ? 'var(--color-primary-50)' : 'transparent',
                color: isActive ? 'var(--color-primary-500)' : 'var(--color-neutral-600)',
                fontWeight: isActive ? 'var(--font-semibold)' : 'var(--font-normal)',
                borderRadius: 'var(--radius-sm)',
                margin: '0 var(--space-2)',
              }}
            >
              <span style={{ color: 'var(--color-neutral-400)', marginRight: 'var(--space-1)' }}>{'#'}</span>
              <span>{channel.name}</span>
              {!isActive && (unreadCounts[channel.id] ?? 0) > 0 && (
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--color-primary-500)',
                  color: 'var(--color-neutral-0)',
                  fontSize: 'var(--text-xs)',
                  fontWeight: 'var(--font-semibold)',
                  minWidth: '18px',
                  height: '18px',
                  padding: '0 var(--space-1)',
                  marginLeft: 'auto',
                }}>
                  {(unreadCounts[channel.id] ?? 0) > 99 ? '99+' : unreadCounts[channel.id]}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div
        style={{
          padding: 'var(--space-3)',
          borderTop: '1px solid var(--color-neutral-200)',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
        }}
      >
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: 'var(--radius-full)',
              background: getAvatarColor(displayName),
              color: 'var(--color-neutral-0)',
              fontWeight: 'var(--font-semibold)',
              fontSize: 'var(--text-sm)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              userSelect: 'none',
            }}
          >
            {getInitials(displayName)}
          </div>
          {status === 'connected' && (
            <span
              role="img"
              aria-label="Online"
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: '10px',
                height: '10px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--color-success-500)',
                border: '2px solid var(--color-surface)',
                boxSizing: 'border-box',
              }}
            />
          )}
        </div>
        <ThemeToggle />
      </div>
    </nav>
    </>
  );
}
