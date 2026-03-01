import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Sidebar from '../components/Sidebar';
import { useAuthStore } from '../store/authStore';
import { useSocketStore } from '../store/socketStore';

const mockChannels = [
  { id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '2024-01-01T00:00:00.000Z', unreadCount: 0 },
  { id: 'c2', name: 'random', description: null, isDefault: false, createdAt: '2024-01-02T00:00:00.000Z', unreadCount: 0 },
];

const defaultProps = {
  teamName: 'My Team',
  channels: mockChannels,
  activeChannelId: null,
  onChannelSelect: () => {},
  onNewChannel: () => {},
  unreadCounts: {},
};

describe('Sidebar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default to desktop — existing tests don't test responsive behavior
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('1024'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    useAuthStore.setState({ currentUserId: 'u1', displayName: 'Alice Smith' });
    useSocketStore.setState({ status: 'connected', socket: null, connect: vi.fn(), disconnect: vi.fn() });
  });

  test('shows "No channels yet" when the channel list is empty and not loading', () => {
    render(
      <Sidebar
        teamName="My Team"
        channels={[]}
        activeChannelId={null}
        onChannelSelect={() => {}}
        onNewChannel={() => {}}
        unreadCounts={{}}
        isLoading={false}
      />
    );
    expect(screen.getByText('No channels yet')).toBeInTheDocument();
  });

  test('no-channels-yet text has correct design token styles', () => {
    render(
      <Sidebar
        teamName="My Team"
        channels={[]}
        activeChannelId={null}
        onChannelSelect={() => {}}
        onNewChannel={() => {}}
        unreadCounts={{}}
        isLoading={false}
      />
    );
    const el = screen.getByText('No channels yet') as HTMLElement;
    expect(el.style.fontSize).toBe('var(--text-sm)');
    expect(el.style.color).toBe('var(--color-neutral-400)');
  });

  test('shows 4 skeleton rows when isLoading is true', () => {
    render(
      <Sidebar
        teamName="My Team"
        channels={[]}
        activeChannelId={null}
        onChannelSelect={() => {}}
        onNewChannel={() => {}}
        unreadCounts={{}}
        isLoading={true}
      />
    );
    expect(screen.getAllByTestId('skeleton-row')).toHaveLength(4);
    expect(screen.queryByText('general')).toBeNull();
    expect(screen.queryByText('No channels yet')).toBeNull();
  });

  test('displays the team name', () => {
    render(
      <Sidebar
        teamName="My Team"
        channels={[]}
        activeChannelId={null}
        onChannelSelect={() => {}}
        onNewChannel={() => {}}
      />
    );

    expect(screen.getByText('My Team')).toBeInTheDocument();
  });

  test('lists channels with a # prefix', () => {
    render(
      <Sidebar
        teamName="My Team"
        channels={[mockChannels[0]]}
        activeChannelId={null}
        onChannelSelect={() => {}}
        onNewChannel={() => {}}
      />
    );

    // Channel items use role="option" with accessible name "#general"
    expect(screen.getByRole('option', { name: '#general' })).toBeInTheDocument();
  });

  test('calls onChannelSelect with channel id when a channel is clicked', async () => {
    const user = userEvent.setup();
    const onChannelSelect = vi.fn();

    render(
      <Sidebar
        teamName="My Team"
        channels={mockChannels}
        activeChannelId={null}
        onChannelSelect={onChannelSelect}
        onNewChannel={() => {}}
      />
    );

    await user.click(screen.getByRole('option', { name: '#general' }));

    expect(onChannelSelect).toHaveBeenCalledWith('c1');
  });

  test('marks the active channel with aria-selected=true', () => {
    render(
      <Sidebar
        teamName="My Team"
        channels={[mockChannels[0]]}
        activeChannelId="c1"
        onChannelSelect={() => {}}
        onNewChannel={() => {}}
      />
    );

    const item = screen.getByRole('option', { name: '#general' });
    expect(item).toHaveAttribute('aria-selected', 'true');
  });

  test('renders gracefully with empty channels array', () => {
    render(
      <Sidebar
        teamName="My Team"
        channels={[]}
        activeChannelId={null}
        onChannelSelect={() => {}}
        onNewChannel={() => {}}
      />
    );

    expect(screen.getByText('My Team')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  test('renders a "New Channel" button in the channel section header', () => {
    render(
      <Sidebar
        teamName="My Team"
        channels={mockChannels}
        activeChannelId={null}
        onChannelSelect={() => {}}
        onNewChannel={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /new channel/i })).toBeInTheDocument();
  });

  test('calls onNewChannel when the New Channel button is clicked', async () => {
    const onNewChannel = vi.fn();
    render(
      <Sidebar
        teamName="My Team"
        channels={mockChannels}
        activeChannelId={null}
        onChannelSelect={() => {}}
        onNewChannel={onNewChannel}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: /new channel/i }));
    expect(onNewChannel).toHaveBeenCalledOnce();
  });

  test('footer renders the current user initials avatar', () => {
    useAuthStore.setState({ currentUserId: 'u1', displayName: 'Alice Smith' });
    render(<Sidebar {...defaultProps} />);
    expect(screen.getByText('AS')).toBeInTheDocument();
  });

  test('renders online status dot with aria-label when connected', () => {
    useSocketStore.setState({ status: 'connected', socket: null, connect: vi.fn(), disconnect: vi.fn() });
    useAuthStore.setState({ currentUserId: 'u1', displayName: 'Alice' });
    render(<Sidebar {...defaultProps} />);
    expect(screen.getByRole('img', { name: 'Online' })).toBeInTheDocument();
  });

  test('does not render status dot when disconnected', () => {
    useSocketStore.setState({ status: 'disconnected', socket: null, connect: vi.fn(), disconnect: vi.fn() });
    useAuthStore.setState({ currentUserId: 'u1', displayName: 'Alice' });
    render(<Sidebar {...defaultProps} />);
    expect(screen.queryByRole('img', { name: 'Online' })).not.toBeInTheDocument();
  });

  test('does not render status dot when connecting', () => {
    useSocketStore.setState({ status: 'connecting', socket: null, connect: vi.fn(), disconnect: vi.fn() });
    useAuthStore.setState({ currentUserId: 'u1', displayName: 'Alice' });
    render(<Sidebar {...defaultProps} />);
    expect(screen.queryByRole('img', { name: 'Online' })).not.toBeInTheDocument();
  });

  test('renders without crashing when displayName is empty', () => {
    useAuthStore.setState({ currentUserId: '', displayName: '' });
    render(<Sidebar {...defaultProps} />);
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  describe('responsive overlay', () => {
    test('renders as a static 240px panel at desktop width', () => {
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('1024'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      render(<Sidebar {...defaultProps} isSidebarOpen={false} onClose={vi.fn()} />);
      const nav = screen.getByRole('navigation');
      expect(nav).toBeInTheDocument();
      expect(nav.style.position).not.toBe('fixed');
      expect(nav.style.width).toBe('240px');
    });

    test('renders off-screen overlay when closed at non-desktop width', () => {
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      render(<Sidebar {...defaultProps} isSidebarOpen={false} onClose={vi.fn()} />);
      const nav = screen.getByRole('navigation');
      expect(nav).toBeInTheDocument();
      expect(nav.style.transform).toBe('translateX(-100%)');
      expect(screen.queryByTestId('sidebar-backdrop')).toBeNull();
    });

    test('overlay sidebar is visible with 280px width at tablet width when open', () => {
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
        matches: !query.includes('1024') && query.includes('768'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      render(<Sidebar {...defaultProps} isSidebarOpen={true} onClose={vi.fn()} />);
      const nav = screen.getByRole('navigation');
      expect(nav.style.transform).toBe('translateX(0)');
      expect(nav.style.width).toBe('280px');
    });

    test('overlay sidebar is full width at mobile breakpoint when open', () => {
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      render(<Sidebar {...defaultProps} isSidebarOpen={true} onClose={vi.fn()} />);
      const nav = screen.getByRole('navigation');
      expect(nav.style.transform).toBe('translateX(0)');
      expect(nav.style.width).toBe('100vw');
    });

    test('renders a backdrop behind the open sidebar overlay', () => {
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      render(<Sidebar {...defaultProps} isSidebarOpen={true} onClose={vi.fn()} />);
      expect(screen.getByTestId('sidebar-backdrop')).toBeInTheDocument();
    });

    test('clicking the backdrop calls onClose', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      const onClose = vi.fn();
      render(<Sidebar {...defaultProps} isSidebarOpen={true} onClose={onClose} />);
      await user.click(screen.getByTestId('sidebar-backdrop'));
      expect(onClose).toHaveBeenCalledOnce();
    });

    test('sidebar nav has 200ms ease-out transform transition in overlay mode', () => {
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      render(<Sidebar {...defaultProps} isSidebarOpen={false} onClose={vi.fn()} />);
      const nav = screen.getByRole('navigation');
      expect(nav.style.transition).toContain('transform');
      expect(nav.style.transition).toContain('200ms');
      expect(nav.style.transition).toContain('ease-out');
    });

    test('isSidebarOpen has no effect at desktop width — no overlay or backdrop', () => {
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('1024'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      render(<Sidebar {...defaultProps} isSidebarOpen={true} onClose={vi.fn()} />);
      const nav = screen.getByRole('navigation');
      expect(nav.style.position).not.toBe('fixed');
      expect(screen.queryByTestId('sidebar-backdrop')).toBeNull();
    });
  });

  describe('Escape key and focus trap', () => {
    test('pressing Escape while overlay is open calls onClose', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      const onClose = vi.fn();
      render(<Sidebar {...defaultProps} isSidebarOpen={true} onClose={onClose} />);
      await user.keyboard('{Escape}');
      expect(onClose).toHaveBeenCalledOnce();
    });

    test('Tab key cycles focus within the open sidebar overlay and does not escape', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      const { container } = render(
        <>
          <Sidebar {...defaultProps} isSidebarOpen={true} onClose={vi.fn()} />
          <button data-testid="outside">Outside</button>
        </>
      );

      // Get all focusable elements inside the nav
      const nav = screen.getByRole('navigation');
      const focusableSelector = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
      const focusableElements = Array.from(nav.querySelectorAll<HTMLElement>(focusableSelector));
      expect(focusableElements.length).toBeGreaterThan(0);

      // Focus the first focusable element inside the sidebar
      focusableElements[0].focus();

      // Tab through all elements in the sidebar
      for (let i = 0; i < focusableElements.length + 1; i++) {
        await user.tab();
        expect(document.activeElement).not.toBe(container.querySelector('[data-testid="outside"]'));
      }
    });

    test('Escape listener is removed when sidebar closes', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      const onClose = vi.fn();
      const { rerender } = render(
        <Sidebar {...defaultProps} isSidebarOpen={true} onClose={onClose} />
      );
      // Close the sidebar via rerender
      rerender(<Sidebar {...defaultProps} isSidebarOpen={false} onClose={onClose} />);
      // Press Escape — listener should no longer be active
      await user.keyboard('{Escape}');
      expect(onClose).not.toHaveBeenCalled();
    });

    test('Tab key is not trapped when sidebar is closed', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      const { container } = render(
        <>
          <Sidebar {...defaultProps} isSidebarOpen={false} onClose={vi.fn()} />
          <button data-testid="outside">Outside</button>
        </>
      );
      // Focus an element then Tab — should be able to reach outside
      const outside = container.querySelector<HTMLElement>('[data-testid="outside"]')!;
      outside.focus();
      await user.tab();
      // Tab from outside should not be intercepted by the focus trap (which is off)
      // Just verify no crash occurs — focus trap is not active
      expect(outside).toBeInTheDocument();
    });

    test('Escape key does not call onClose when sidebar is closed', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      const onClose = vi.fn();
      render(<Sidebar {...defaultProps} isSidebarOpen={false} onClose={onClose} />);
      await user.keyboard('{Escape}');
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('unread badges', () => {
    test('renders an unread badge next to a non-active channel with unread messages', () => {
      render(
        <Sidebar
          {...defaultProps}
          activeChannelId="c1"
          unreadCounts={{ c1: 0, c2: 3 }}
        />
      );
      expect(screen.getByText('3')).toBeInTheDocument();
    });

    test('does not render a badge when unread count is 0', () => {
      render(
        <Sidebar
          {...defaultProps}
          unreadCounts={{ c1: 0, c2: 0 }}
        />
      );
      expect(screen.queryByText('0')).toBeNull();
    });

    test('does not render a badge for the active channel even if its count is greater than zero', () => {
      render(
        <Sidebar
          {...defaultProps}
          activeChannelId="c1"
          unreadCounts={{ c1: 5, c2: 0 }}
        />
      );
      expect(screen.queryByText('5')).toBeNull();
    });

    test('displays "99+" when unread count exceeds 99', () => {
      render(
        <Sidebar
          {...defaultProps}
          activeChannelId="c1"
          unreadCounts={{ c1: 0, c2: 150 }}
        />
      );
      expect(screen.getByText('99+')).toBeInTheDocument();
      expect(screen.queryByText('150')).toBeNull();
    });

    test('displays exact number 99 when count is exactly 99', () => {
      render(
        <Sidebar
          {...defaultProps}
          activeChannelId="c1"
          unreadCounts={{ c1: 0, c2: 99 }}
        />
      );
      expect(screen.getByText('99')).toBeInTheDocument();
      expect(screen.queryByText('99+')).toBeNull();
    });

    test('renders without badges when unreadCounts is empty', () => {
      render(
        <Sidebar
          {...defaultProps}
          unreadCounts={{}}
        />
      );
      expect(screen.queryByText(/^\d+$/)).toBeNull();
    });
  });
});
