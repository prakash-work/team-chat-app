import type { ChannelResponse } from '../api/channel';
import ThemeToggle from './ThemeToggle';

interface SidebarProps {
  teamName: string;
  channels: ChannelResponse[];
  activeChannelId: string | null;
  onChannelSelect: (id: string) => void;
}

export default function Sidebar({ teamName, channels, activeChannelId, onChannelSelect }: SidebarProps) {
  return (
    <nav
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
              <span style={{ color: 'var(--color-neutral-400)', marginRight: 'var(--space-1)' }}>{'#'}</span><span>{channel.name}</span>
            </div>
          );
        })}
      </div>

      <div
        style={{
          padding: 'var(--space-3)',
          borderTop: '1px solid var(--color-neutral-200)',
        }}
      >
        <ThemeToggle />
      </div>
    </nav>
  );
}
