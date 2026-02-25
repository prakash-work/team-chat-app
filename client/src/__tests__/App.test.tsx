import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import * as authApi from '../api/auth';
import * as teamApi from '../api/team';
import * as channelApi from '../api/channel';

vi.mock('../api/auth');
vi.mock('../api/team');
vi.mock('../api/channel');
vi.mock('socket.io-client');

const { mockConnect, mockDisconnect } = vi.hoisted(() => ({
  mockConnect: vi.fn(),
  mockDisconnect: vi.fn(),
}));

vi.mock('../store/socketStore', () => ({
  useSocketStore: {
    getState: () => ({
      connect: mockConnect,
      disconnect: mockDisconnect,
      socket: null,
      status: 'disconnected',
    }),
    setState: vi.fn(),
    subscribe: vi.fn(),
  },
}));

describe('App bootstrap', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');
    vi.clearAllMocks();
  });

  test('redirects to /create-team when authenticated user has no team', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue({
      user: { id: 'u1', email: 'test@test.com', displayName: 'Test', createdAt: new Date().toISOString() },
    });
    vi.mocked(teamApi.getUserTeam).mockResolvedValue({ team: null });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /create your team/i })).toBeInTheDocument();
    });
  });

  test('shows main app when authenticated user has a team', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue({
      user: { id: 'u1', email: 'test@test.com', displayName: 'Test', createdAt: new Date().toISOString() },
    });
    vi.mocked(teamApi.getUserTeam).mockResolvedValue({
      team: { id: '1', name: 'My Team', createdAt: new Date().toISOString(), ownerId: 'u1' },
    });
    vi.mocked(channelApi.getTeamChannels).mockResolvedValue({
      channels: [{ id: 'c1', name: 'general', description: null, isDefault: true, createdAt: new Date().toISOString() }],
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('navigation')).toBeInTheDocument();
    });
  });

  test('redirects to /login when not authenticated', async () => {
    vi.mocked(authApi.getCurrentUser).mockRejectedValue(new Error('Unauthorized'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    });
  });

  test('initiates socket connection after successful auth check', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue({
      user: { id: 'u1', email: 'test@test.com', displayName: 'Test', createdAt: new Date().toISOString() },
    });
    vi.mocked(teamApi.getUserTeam).mockResolvedValue({
      team: { id: '1', name: 'My Team', createdAt: new Date().toISOString(), ownerId: 'u1' },
    });
    vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: [] });

    render(<App />);

    await waitFor(() => {
      expect(mockConnect).toHaveBeenCalledOnce();
    });
  });

  test('does not initiate socket connection when auth check fails', async () => {
    vi.mocked(authApi.getCurrentUser).mockRejectedValue(new Error('Unauthorized'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    });
    expect(mockConnect).not.toHaveBeenCalled();
  });

  test('disconnects socket when Bootstrap component unmounts', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue({
      user: { id: 'u1', email: 'test@test.com', displayName: 'Test', createdAt: new Date().toISOString() },
    });
    vi.mocked(teamApi.getUserTeam).mockResolvedValue({
      team: { id: '1', name: 'My Team', createdAt: new Date().toISOString(), ownerId: 'u1' },
    });
    vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: [] });

    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(mockConnect).toHaveBeenCalledOnce();
    });

    unmount();
    expect(mockDisconnect).toHaveBeenCalled();
  });
});
