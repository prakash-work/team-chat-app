import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AppShell from '../components/AppShell';
import * as channelApi from '../api/channel';
import { useSocketStore } from '../store/socketStore';
import { useChannelStore } from '../store/channelStore';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../api/channel');
vi.mock('socket.io-client');

const mockChannels = [
  { id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '2024-01-01T00:00:00.000Z', unreadCount: 0 },
];

const mockTwoChannels = [
  { id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '2024-01-01T00:00:00.000Z', unreadCount: 0 },
  { id: 'c2', name: 'random', description: null, isDefault: false, createdAt: '2024-01-02T00:00:00.000Z', unreadCount: 0 },
];

const mockTwoChannelsWithUnread = [
  { id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '2024-01-01T00:00:00.000Z', unreadCount: 2 },
  { id: 'c2', name: 'random', description: null, isDefault: false, createdAt: '2024-01-02T00:00:00.000Z', unreadCount: 1 },
];

const fakeSocket = {
  emit: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  disconnect: vi.fn(),
  _emit: (event: string, data: unknown) => {
    fakeSocket.on.mock.calls
      .filter(([ev]: [string]) => ev === event)
      .forEach(([, handler]: [string, Function]) => handler(data));
  },
};

describe('AppShell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('1024'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    vi.mocked(channelApi.markChannelRead).mockResolvedValue(undefined);
    useSocketStore.setState({ socket: null, status: 'disconnected' });
    useChannelStore.setState({ channels: [], isLoading: false, error: null, unreadCounts: {} });
  });

  test('renders nav sidebar and main content area', async () => {
    vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

    render(
      <MemoryRouter>
        <AppShell teamId="t1" teamName="My Team" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('navigation')).toBeInTheDocument();
    });
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  test('does not render a visible right panel', async () => {
    vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

    render(
      <MemoryRouter>
        <AppShell teamId="t1" teamName="My Team" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('navigation')).toBeInTheDocument();
    });

    const aside = document.querySelector('aside');
    if (aside) {
      expect(aside).not.toBeVisible();
    }
  });

  test('clicking a channel in the sidebar makes it active', async () => {
    const user = userEvent.setup();
    vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockTwoChannels });

    render(
      <MemoryRouter>
        <AppShell teamId="t1" teamName="My Team" />
      </MemoryRouter>
    );

    await screen.findByRole('option', { name: '#general' });

    await user.click(screen.getByRole('option', { name: '#random' }));

    await waitFor(() => {
      expect(screen.getByRole('option', { name: '#random' })).toHaveAttribute('aria-selected', 'true');
    });

    expect(screen.getByRole('option', { name: '#general' })).toHaveAttribute('aria-selected', 'false');
  });

  test('shows a loading state while channels are being fetched', async () => {
    vi.mocked(channelApi.getTeamChannels).mockImplementation(() => new Promise(() => {}));

    render(
      <MemoryRouter>
        <AppShell teamId="t1" teamName="My Team" />
      </MemoryRouter>
    );

    expect(screen.getAllByTestId('skeleton-row').length).toBeGreaterThanOrEqual(4);
  });

  test('Sidebar receives isLoading from channelStore and shows skeletons while loading', async () => {
    vi.mocked(channelApi.getTeamChannels).mockImplementation(() => new Promise(() => {}));

    render(
      <MemoryRouter>
        <AppShell teamId="t1" teamName="My Team" />
      </MemoryRouter>
    );

    expect(screen.getAllByTestId('skeleton-row').length).toBeGreaterThanOrEqual(4);
  });

  test('ThemeToggle is present in the AppShell UI', async () => {
    vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

    render(
      <MemoryRouter>
        <AppShell teamId="t1" teamName="My Team" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('navigation')).toBeInTheDocument();
    });

    expect(
      screen.getByRole('button', { name: /light/i }) ||
      screen.getByRole('button', { name: /dark/i }) ||
      screen.getByRole('button', { name: /system/i })
    ).toBeInTheDocument();
  });

  describe('unread counts integration', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });
      useChannelStore.setState({ channels: [], isLoading: false, error: null, unreadCounts: {} });
    });

    test('populates channelStore.unreadCounts from the channel load response', async () => {
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({
        channels: [
          { id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '2024-01-01T00:00:00.000Z', unreadCount: 3 },
          { id: 'c2', name: 'random', description: null, isDefault: false, createdAt: '2024-01-02T00:00:00.000Z', unreadCount: 0 },
        ],
      });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });

      expect(useChannelStore.getState().unreadCounts).toEqual({ c1: 3, c2: 0 });
    });

    test('calls markChannelRead and clears unreadCount when switching to a channel', async () => {
      const user = userEvent.setup();
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockTwoChannelsWithUnread });
      vi.mocked(channelApi.markChannelRead).mockResolvedValue(undefined);

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });
      // c2 has badge "1", so accessible name is "#random 1"
      const options = screen.getAllByRole('option');
      const randomOption = options.find((el) => el.textContent?.includes('random'))!;
      await user.click(randomOption);

      await waitFor(() => {
        expect(channelApi.markChannelRead).toHaveBeenCalledWith('c2');
      });
      expect(useChannelStore.getState().unreadCounts['c2']).toBe(0);
    });

    test('calls markChannelRead when message:new arrives on the active channel', async () => {
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });
      vi.mocked(channelApi.markChannelRead).mockResolvedValue(undefined);

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });

      fakeSocket._emit('message:new', { id: 'm1', channelId: 'c1', content: 'hi', createdAt: '2026-01-01T00:00:00Z', author: { id: 'u1', displayName: 'Bob' } });

      await waitFor(() => {
        expect(channelApi.markChannelRead).toHaveBeenCalledWith('c1');
      });
    });

    test('AppShell handles channels missing unreadCount field gracefully', async () => {
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({
        channels: [{ id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '2024-01-01T00:00:00.000Z' }] as any,
      });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });

      expect(useChannelStore.getState().unreadCounts['c1']).toBe(0);
    });
  });

  describe('channel creation integration', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });
      useChannelStore.setState({ channels: [], isLoading: false, error: null, unreadCounts: {} });
    });

    test('emits team:join with the teamId after channels are loaded and socket is connected', async () => {
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });

      expect(fakeSocket.emit).toHaveBeenCalledWith('team:join', { teamId: 't1' });
    });

    test('shows CreateChannelModal when the New Channel button is clicked', async () => {
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });
      await userEvent.click(screen.getByRole('button', { name: /new channel/i }));

      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    test('hides CreateChannelModal when onClose is triggered', async () => {
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });
      await userEvent.click(screen.getByRole('button', { name: /new channel/i }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: /close/i }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    test('appends a new channel to channelStore when channel:created socket event is received', async () => {
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });

      const onCall = fakeSocket.on.mock.calls.find(([ev]: [string]) => ev === 'channel:created');
      expect(onCall).toBeDefined();
      const handler = onCall[1];
      handler({ id: 'c2', name: 'announcements', description: null, createdAt: '2026-01-01T00:00:00Z', createdById: 'u1' });

      await screen.findByRole('option', { name: '#announcements' });
    });

    test('auto-selects the newly created channel after CreateChannelModal succeeds', async () => {
      const newChannel = { id: 'c3', name: 'design', description: null, isDefault: false, createdAt: '2026-01-01T00:00:00Z', createdById: 'u1' };
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });
      vi.mocked(channelApi.createChannel).mockResolvedValue({ channel: newChannel });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });
      await userEvent.click(screen.getByRole('button', { name: /new channel/i }));
      await userEvent.type(screen.getByLabelText(/channel name/i), 'design');
      await userEvent.click(screen.getByRole('button', { name: /create channel/i }));

      await waitFor(() =>
        expect(screen.getByRole('option', { name: '#design' })).toHaveAttribute('aria-selected', 'true')
      );
    });
  });

  describe('responsive layout — sidebar state', () => {
    test('hamburger button in MainContent sets isSidebarOpen to true in AppShell', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('navigation')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /open sidebar/i }));

      expect(screen.getByRole('navigation')).toHaveAttribute('data-sidebar-open', 'true');
    });

    test('selecting a channel in the overlay sidebar closes the sidebar', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockTwoChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await waitFor(() => expect(screen.getByRole('navigation')).toBeInTheDocument());

      // Open the sidebar
      await user.click(screen.getByRole('button', { name: /open sidebar/i }));
      expect(screen.getByRole('navigation')).toHaveAttribute('data-sidebar-open', 'true');

      // Click a channel option to close it
      await user.click(screen.getByRole('option', { name: '#random' }));
      expect(screen.getByRole('navigation')).toHaveAttribute('data-sidebar-open', 'false');
    });

    test('Escape key closes the sidebar overlay in AppShell', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((_query: string) => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await waitFor(() => expect(screen.getByRole('navigation')).toBeInTheDocument());

      // Open sidebar
      await user.click(screen.getByRole('button', { name: /open sidebar/i }));
      expect(screen.getByRole('navigation')).toHaveAttribute('data-sidebar-open', 'true');

      // Press Escape to close
      await user.keyboard('{Escape}');
      expect(screen.getByRole('navigation')).toHaveAttribute('data-sidebar-open', 'false');
    });

    test('Sidebar receives isSidebarOpen prop defaulting to false', async () => {
      vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('1024'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })));
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('navigation')).toBeInTheDocument();
      });

      expect(screen.getByRole('navigation')).toHaveAttribute('data-sidebar-open', 'false');
    });
  });

  describe('socket room events', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      useSocketStore.setState({ socket: fakeSocket as any, status: 'connected' });
      useChannelStore.setState({ channels: [], isLoading: false, error: null, unreadCounts: {} });
    });

    test('emits channel:join when activeChannelId is set on mount', async () => {
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });

      expect(fakeSocket.emit).toHaveBeenCalledWith('channel:join', { channelId: 'c1' });
    });

    test('emits channel:join with new channelId when user switches channels', async () => {
      const user = userEvent.setup();
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockTwoChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });
      fakeSocket.emit.mockClear();

      await user.click(screen.getByRole('option', { name: '#random' }));

      expect(fakeSocket.emit).toHaveBeenCalledWith('channel:join', { channelId: 'c2' });
    });

    test('emits channel:leave for the previous channel when switching channels', async () => {
      const user = userEvent.setup();
      vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: mockTwoChannels });

      render(
        <MemoryRouter>
          <AppShell teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

      await screen.findByRole('option', { name: '#general' });
      fakeSocket.emit.mockClear();

      await user.click(screen.getByRole('option', { name: '#random' }));

      const calls = fakeSocket.emit.mock.calls;
      const leaveIdx = calls.findIndex(([ev, data]) => ev === 'channel:leave' && data?.channelId === 'c1');
      const joinIdx = calls.findIndex(([ev, data]) => ev === 'channel:join' && data?.channelId === 'c2');

      expect(leaveIdx).toBeGreaterThanOrEqual(0);
      expect(joinIdx).toBeGreaterThanOrEqual(0);
      expect(leaveIdx).toBeLessThan(joinIdx);
    });
  });
});
