import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import ReconnectionBanner from '../components/ReconnectionBanner';
import { useSocketStore } from '../store/socketStore';

describe('ReconnectionBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('1024'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    useSocketStore.setState({
      socket: null,
      status: 'connected',
      reconnecting: false,
      hasConnected: true,
      connect: vi.fn(),
      disconnect: vi.fn(),
    });
  });

  test('renders nothing when status is connected and not reconnecting', () => {
    render(<ReconnectionBanner />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('shows the connection lost banner when reconnecting is true', () => {
    useSocketStore.setState({ status: 'disconnected', reconnecting: true, hasConnected: true, socket: null });
    render(<ReconnectionBanner />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('Connection lost. Reconnecting...')).toBeInTheDocument();
    const banner = screen.getByRole('status');
    expect(banner).toHaveAttribute('aria-live', 'polite');
    expect(banner.style.background).toBe('var(--color-warning-50)');
    expect(banner.style.color).toBe('var(--color-warning-500)');
  });

  test('renders nothing during the initial connection attempt (hasConnected is false)', () => {
    useSocketStore.setState({ status: 'connecting', reconnecting: false, hasConnected: false, socket: null });
    render(<ReconnectionBanner />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('shows "Reconnected" confirmation when connection is re-established after a disconnect', () => {
    useSocketStore.setState({ status: 'disconnected', reconnecting: true, hasConnected: true, socket: null });
    render(<ReconnectionBanner />);
    expect(screen.getByText('Connection lost. Reconnecting...')).toBeInTheDocument();
    act(() => {
      useSocketStore.setState({ status: 'connected', reconnecting: false });
    });
    expect(screen.getByText('Reconnected')).toBeInTheDocument();
    const banner = screen.getByRole('status');
    expect(banner.style.background).toBe('var(--color-success-50)');
    expect(banner.style.color).toBe('var(--color-success-500)');
  });

  describe('"Reconnected" banner auto-dismissal', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    test('"Reconnected" banner disappears after 3 seconds', () => {
      useSocketStore.setState({ status: 'disconnected', reconnecting: true, hasConnected: true, socket: null });
      render(<ReconnectionBanner />);
      act(() => {
        useSocketStore.setState({ status: 'connected', reconnecting: false });
      });
      expect(screen.getByText('Reconnected')).toBeInTheDocument();
      act(() => { vi.advanceTimersByTime(3001); });
      expect(screen.queryByRole('status')).toBeNull();
    });

    test('unmounting while the reconnected timer is pending does not throw', () => {
      useSocketStore.setState({ status: 'disconnected', reconnecting: true, hasConnected: true, socket: null });
      const { unmount } = render(<ReconnectionBanner />);
      act(() => {
        useSocketStore.setState({ status: 'connected', reconnecting: false });
      });
      expect(screen.getByText('Reconnected')).toBeInTheDocument();
      expect(() => unmount()).not.toThrow();
    });
  });
});
