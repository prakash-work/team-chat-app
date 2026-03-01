import { Plus } from 'lucide-react';
import type { ChannelResponse } from '../api/channel';
import ThemeToggle from './ThemeToggle';
import { useAuthStore } from '../store/authStore';
import { useSocketStore } from '../store/socketStore';
import { getInitials, getAvatarColor } from '../utils/avatar';

interface SidebarProps {
  teamName: string;
  channels: ChannelResponse[];
  activeChannelId: string | null;
  onChannelSelect: (id: string) => void;
  onNewChannel: () => void;
  unreadCounts: Record<string, number>;
  isSidebarOpen?: boolean;
  onClose?: () => void;
}

export default function Sidebar({ teamName, channels, activeChannelId, onChannelSelect, onNewChannel, unreadCounts = {}, isSidebarOpen = false, onClose }: SidebarProps) {
  const displayName = useAuthStore((s) => s.displayName);
  const status = useSocketStore((s) => s.status);

  return (
    <nav
      data-sidebar-open={String(isSidebarOpen)}
      style={{
        width: '240px',
        minWidth: '240px',
        background: 'var(--color-surface-sunken)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
      }}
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
        {channels.map((channel) => {
          const isActive = channel.id === activeChannelId;
          return (
            <div
              key={channel.id}
              role="option"
              aria-selected={isActive}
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
                  color: '#ffffff',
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
              color: '#ffffff',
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
  );
}
