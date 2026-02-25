import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AppShell from '../components/AppShell';
import * as channelApi from '../api/channel';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../api/channel');

const mockChannels = [
  { id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '2024-01-01T00:00:00.000Z' },
];

const mockTwoChannels = [
  { id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'c2', name: 'random', description: null, isDefault: false, createdAt: '2024-01-02T00:00:00.000Z' },
];

describe('AppShell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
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
});
