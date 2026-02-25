import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Sidebar from '../components/Sidebar';

const mockChannels = [
  { id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'c2', name: 'random', description: null, isDefault: false, createdAt: '2024-01-02T00:00:00.000Z' },
];

describe('Sidebar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('displays the team name', () => {
    render(
      <Sidebar
        teamName="My Team"
        channels={[]}
        activeChannelId={null}
        onChannelSelect={() => {}}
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
      />
    );

    expect(screen.getByText('My Team')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });
});
