import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MessageList from '../components/MessageList';
import { useMessageStore } from '../store/messageStore';
import { formatAbsoluteTimestamp } from '../utils/formatTimestamp';

describe('MessageList', () => {
  beforeEach(() => {
    useMessageStore.setState({
      messages: {
        c1: [
          { id: 'm1', channelId: 'c1', content: 'Hello world', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
          { id: 'm2', channelId: 'c1', content: 'Second message', createdAt: '2024-01-01T00:01:00.000Z', author: { id: 'u2', displayName: 'Bob' } },
        ],
      },
      sendError: null,
      cursors: {},
      hasMore: {},
      historyLoading: {},
      historyError: {},
    });
  });

  test('shows the channel empty state when there are no messages and not loading', () => {
    useMessageStore.setState({ messages: { c1: [] }, historyLoading: { c1: false }, historyError: {}, hasMore: {}, cursors: {} });
    render(<MessageList channelId="c1" channelName="general" />);
    expect(screen.getByText('This is the beginning of #general')).toBeInTheDocument();
    expect(screen.getByText('Send the first message')).toBeInTheDocument();
  });

  test('empty state heading and prompt have the correct design token styles', () => {
    useMessageStore.setState({ messages: { c1: [] }, historyLoading: { c1: false }, historyError: {}, hasMore: {}, cursors: {} });
    render(<MessageList channelId="c1" channelName="general" />);
    const heading = screen.getByText('This is the beginning of #general') as HTMLElement;
    expect(heading.style.fontSize).toBe('var(--text-md)');
    expect(heading.style.fontWeight).toBe('var(--font-medium)');
    expect(heading.style.color).toBe('var(--color-neutral-500)');
    const prompt = screen.getByText('Send the first message') as HTMLElement;
    expect(prompt.style.fontSize).toBe('var(--text-sm)');
    expect(prompt.style.color).toBe('var(--color-neutral-400)');
  });

  test('does not show empty state when messages exist', () => {
    // beforeEach already sets 2 messages for c1
    render(<MessageList channelId="c1" channelName="general" />);
    expect(screen.queryByText(/This is the beginning of/)).toBeNull();
  });

  test('does not show empty state while history is loading', () => {
    useMessageStore.setState({ messages: { c1: [] }, historyLoading: { c1: true }, historyError: {}, hasMore: {}, cursors: {} });
    render(<MessageList channelId="c1" channelName="general" />);
    expect(screen.queryByText(/This is the beginning of/)).toBeNull();
  });

  test('empty state heading handles channelName with special characters', () => {
    useMessageStore.setState({ messages: { c1: [] }, historyLoading: { c1: false }, historyError: {}, hasMore: {}, cursors: {} });
    render(<MessageList channelId="c1" channelName="it's-a-test" />);
    expect(screen.getByText("This is the beginning of #it's-a-test")).toBeInTheDocument();
  });

  test('shows skeleton rows when historyLoading is true, not the loading text', () => {
    useMessageStore.setState({ messages: { c1: [] }, historyLoading: { c1: true }, historyError: {}, hasMore: {}, cursors: {} });
    render(<MessageList channelId="c1" channelName="general" />);
    const skeletonAvatars = screen.getAllByTestId('skeleton-avatar');
    expect(skeletonAvatars.length).toBeGreaterThanOrEqual(4);
    expect(skeletonAvatars.length).toBeLessThanOrEqual(5);
    expect(screen.queryByText(/loading older messages/i)).toBeNull();
  });

  test('skeleton rows are removed immediately when messages arrive', () => {
    useMessageStore.setState({ messages: { c1: [] }, historyLoading: { c1: true }, historyError: {}, hasMore: {}, cursors: {} });
    render(<MessageList channelId="c1" channelName="general" />);
    expect(screen.getAllByTestId('skeleton-avatar').length).toBeGreaterThan(0);
    act(() => {
      useMessageStore.setState({
        historyLoading: { c1: false },
        messages: { c1: [{ id: 'm1', channelId: 'c1', content: 'Hello world', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } }] },
      });
    });
    expect(screen.queryByTestId('skeleton-avatar')).toBeNull();
    expect(screen.getByText('Hello world')).toBeInTheDocument();
  });

  test('renders messages for the given channelId from messageStore', () => {
    render(<MessageList channelId="c1" />);
    expect(screen.getByText('Hello world')).toBeInTheDocument();
    expect(screen.getByText('Second message')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  test('has role="log" and aria-live="polite" for screen reader accessibility', () => {
    render(<MessageList channelId="c1" />);
    const log = screen.getByRole('log');
    expect(log).toBeInTheDocument();
    expect(log).toHaveAttribute('aria-live', 'polite');
  });

  test('renders empty list gracefully when no messages exist for the channel', () => {
    render(<MessageList channelId="no-messages" />);
    expect(screen.getByRole('log')).toBeInTheDocument();
  });

  // Behavior 8: scroll anchor
  test('renders a scroll anchor at the bottom of the message list', () => {
    render(<MessageList channelId="c1" />);
    expect(screen.getByTestId('scroll-anchor')).toBeInTheDocument();
  });

  // Behavior 9: consecutive message collapse
  describe('message collapse', () => {
    test('hides avatar and sender name for consecutive messages from the same author within 5 minutes', () => {
      useMessageStore.setState({
        messages: {
          c1: [
            { id: 'm1', channelId: 'c1', content: 'First', createdAt: '2024-01-01T12:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
            { id: 'm2', channelId: 'c1', content: 'Second', createdAt: '2024-01-01T12:02:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
            { id: 'm3', channelId: 'c1', content: 'Third', createdAt: '2024-01-01T12:03:00.000Z', author: { id: 'u2', displayName: 'Bob' } },
          ],
        },
      });

      render(<MessageList channelId="c1" />);

      // Alice's name should appear once (first message only), Bob's once
      const aliceElements = screen.getAllByText('Alice');
      expect(aliceElements).toHaveLength(1);
      expect(screen.getByText('Bob')).toBeInTheDocument();
    });

    test('shows avatar and sender name when the author changes', () => {
      useMessageStore.setState({
        messages: {
          c1: [
            { id: 'm1', channelId: 'c1', content: 'Alice msg', createdAt: '2024-01-01T12:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
            { id: 'm2', channelId: 'c1', content: 'Bob msg', createdAt: '2024-01-01T12:01:00.000Z', author: { id: 'u2', displayName: 'Bob' } },
          ],
        },
      });

      render(<MessageList channelId="c1" />);

      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.getByText('Bob')).toBeInTheDocument();
    });

    test('shows avatar and sender name when the same author sends after more than 5 minutes', () => {
      useMessageStore.setState({
        messages: {
          c1: [
            { id: 'm1', channelId: 'c1', content: 'Early msg', createdAt: '2024-01-01T12:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
            { id: 'm2', channelId: 'c1', content: 'Late msg', createdAt: '2024-01-01T12:06:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
          ],
        },
      });

      render(<MessageList channelId="c1" />);

      const aliceElements = screen.getAllByText('Alice');
      expect(aliceElements).toHaveLength(2);
    });
  });

  // Behavior 10: loading indicator
  describe('loading indicator', () => {
    test('shows a loading indicator at the top when historyLoading is true for the channel', () => {
      useMessageStore.setState({
        messages: { c1: [] },
        historyLoading: { c1: true },
      });

      render(<MessageList channelId="c1" />);

      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(screen.getAllByTestId('skeleton-avatar').length).toBeGreaterThan(0);
    });

    test('does not show loading indicator when hasMore is false', () => {
      useMessageStore.setState({
        messages: { c1: [] },
        hasMore: { c1: false },
        historyLoading: { c1: false },
      });

      render(<MessageList channelId="c1" />);

      expect(screen.queryByRole('status')).toBeNull();
    });
  });

  // Behavior 11: error state with retry
  describe('error state', () => {
    test('shows an error message when historyError is set for the channel', () => {
      useMessageStore.setState({
        messages: { c1: [] },
        historyError: { c1: 'Failed to load messages' },
      });

      render(<MessageList channelId="c1" onRetry={vi.fn()} />);

      expect(screen.getByText(/Failed to load messages/i)).toBeInTheDocument();
    });

    test('calls onRetry when the retry button is clicked', () => {
      useMessageStore.setState({
        messages: { c1: [] },
        historyError: { c1: 'Failed to load messages' },
      });

      const onRetry = vi.fn();
      render(<MessageList channelId="c1" onRetry={onRetry} />);

      fireEvent.click(screen.getByRole('button', { name: /retry/i }));

      expect(onRetry).toHaveBeenCalledOnce();
    });
  });

  // Behavior 12: scroll to top triggers load more
  describe('scroll to top triggers load more', () => {
    test('calls onLoadMore when scrolled to the top and hasMore is true', () => {
      useMessageStore.setState({
        messages: { c1: [] },
        hasMore: { c1: true },
        historyLoading: { c1: false },
      });

      const onLoadMore = vi.fn();
      render(<MessageList channelId="c1" onLoadMore={onLoadMore} />);

      const logEl = screen.getByRole('log');
      fireEvent.scroll(logEl, { target: { scrollTop: 0 } });

      expect(onLoadMore).toHaveBeenCalledOnce();
    });

    test('does not call onLoadMore when hasMore is false', () => {
      useMessageStore.setState({
        messages: { c1: [] },
        hasMore: { c1: false },
        historyLoading: { c1: false },
      });

      const onLoadMore = vi.fn();
      render(<MessageList channelId="c1" onLoadMore={onLoadMore} />);

      const logEl = screen.getByRole('log');
      fireEvent.scroll(logEl, { target: { scrollTop: 0 } });

      expect(onLoadMore).not.toHaveBeenCalled();
    });

    test('does not call onLoadMore when historyLoading is already true', () => {
      useMessageStore.setState({
        messages: { c1: [] },
        hasMore: { c1: true },
        historyLoading: { c1: true },
      });

      const onLoadMore = vi.fn();
      render(<MessageList channelId="c1" onLoadMore={onLoadMore} />);

      const logEl = screen.getByRole('log');
      fireEvent.scroll(logEl, { target: { scrollTop: 0 } });

      expect(onLoadMore).not.toHaveBeenCalled();
    });
  });

  // Behavior 7: relative timestamp
  test('displays relative timestamp next to sender name', () => {
    const createdAt = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    useMessageStore.setState({
      messages: {
        c1: [{ id: 'm1', channelId: 'c1', content: 'Hello', createdAt, author: { id: 'u1', displayName: 'Alice' } }],
      },
      sendError: null, cursors: {}, hasMore: {}, historyLoading: {}, historyError: {},
    });

    render(<MessageList channelId="c1" />);

    const timestamps = screen.getAllByText(/min ago/);
    expect(timestamps.length).toBeGreaterThan(0);
    expect(timestamps[0].textContent).not.toContain(':');
  });

  // Behavior 8: timestamp styled per design spec
  test('timestamp span has correct design token styles', () => {
    const createdAt = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    useMessageStore.setState({
      messages: {
        c1: [{ id: 'm1', channelId: 'c1', content: 'Hello', createdAt, author: { id: 'u1', displayName: 'Alice' } }],
      },
      sendError: null, cursors: {}, hasMore: {}, historyLoading: {}, historyError: {},
    });

    render(<MessageList channelId="c1" />);

    const el = document.querySelector('[data-testid="message-timestamp"]') as HTMLElement;
    expect(el).not.toBeNull();
    expect(el.style.fontSize).toBe('var(--text-xs)');
    expect(el.style.color).toBe('var(--color-neutral-400)');
    expect(el.style.marginLeft).toBe('var(--space-2)');
  });

  // Behavior 9: auto-refresh
  describe('timestamps auto-refresh', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    test('timestamps re-render after 60 seconds', () => {
      const createdAt = new Date(Date.now()).toISOString();
      useMessageStore.setState({
        messages: {
          c1: [{ id: 'm1', channelId: 'c1', content: 'Hello', createdAt, author: { id: 'u1', displayName: 'Alice' } }],
        },
        sendError: null, cursors: {}, hasMore: {}, historyLoading: {}, historyError: {},
      });

      render(<MessageList channelId="c1" />);
      expect(screen.getByTestId('message-timestamp').textContent).toBe('just now');

      act(() => { vi.advanceTimersByTime(61_000); });
      expect(screen.getByTestId('message-timestamp').textContent).toBe('1 min ago');
    });
  });

  // Behavior 10: collapsed messages have no timestamp
  test('collapsed messages do not render a timestamp beside the name', () => {
    const base = Date.now();
    useMessageStore.setState({
      messages: {
        c1: [
          { id: 'm1', channelId: 'c1', content: 'First', createdAt: new Date(base).toISOString(), author: { id: 'u1', displayName: 'Alice' } },
          { id: 'm2', channelId: 'c1', content: 'Second', createdAt: new Date(base + 60 * 1000).toISOString(), author: { id: 'u1', displayName: 'Alice' } },
        ],
      },
      sendError: null, cursors: {}, hasMore: {}, historyLoading: {}, historyError: {},
    });

    render(<MessageList channelId="c1" />);
    const timestamps = document.querySelectorAll('[data-testid="message-timestamp"]');
    expect(timestamps.length).toBe(1);
  });

  // Behavior 11: collapsed message body has title tooltip
  test('collapsed message body has a title attribute with the full absolute timestamp', () => {
    const base = Date.now();
    const collapsedAt = new Date(base + 60 * 1000).toISOString();
    useMessageStore.setState({
      messages: {
        c1: [
          { id: 'm1', channelId: 'c1', content: 'First', createdAt: new Date(base).toISOString(), author: { id: 'u1', displayName: 'Alice' } },
          { id: 'm2', channelId: 'c1', content: 'Collapsed msg', createdAt: collapsedAt, author: { id: 'u1', displayName: 'Alice' } },
        ],
      },
      sendError: null, cursors: {}, hasMore: {}, historyLoading: {}, historyError: {},
    });

    render(<MessageList channelId="c1" />);
    const collapsedBody = screen.getByText('Collapsed msg');
    expect(collapsedBody.getAttribute('title')).toBe(formatAbsoluteTimestamp(collapsedAt));

    const firstBody = screen.getByText('First');
    expect(firstBody.getAttribute('title')).toBeFalsy();
  });

  // Slice 5: Avatar Popover integration
  describe('avatar popover', () => {
    // Behavior 7: clicking avatar opens popover
    test('clicking a non-collapsed message avatar opens the popover with the correct author', async () => {
      render(<MessageList channelId="c1" />);
      const avatarButton = screen.getByRole('button', { name: /alice/i });
      await userEvent.click(avatarButton);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getAllByText('Alice').length).toBeGreaterThan(0);
    });

    // Behavior 8: clicking same avatar again closes popover
    test('clicking the same avatar again closes the popover', async () => {
      render(<MessageList channelId="c1" />);
      const avatarButton = screen.getByRole('button', { name: /alice/i });
      await userEvent.click(avatarButton);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await userEvent.click(avatarButton);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Behavior 9: opening second popover closes first
    test('opening a second avatar popover closes the first one', async () => {
      useMessageStore.setState({
        messages: {
          c1: [
            { id: 'm1', channelId: 'c1', content: 'Alice msg', createdAt: '2024-01-01T00:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
            { id: 'm2', channelId: 'c1', content: 'Bob msg', createdAt: '2024-01-01T01:00:00.000Z', author: { id: 'u2', displayName: 'Bob' } },
          ],
        },
        sendError: null, cursors: {}, hasMore: {}, historyLoading: {}, historyError: {},
      });

      render(<MessageList channelId="c1" />);
      const aliceBtn = screen.getByRole('button', { name: /alice/i });
      const bobBtn = screen.getByRole('button', { name: /bob/i });

      await userEvent.click(aliceBtn);
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      await userEvent.click(bobBtn);
      expect(screen.queryAllByRole('dialog')).toHaveLength(1);
      expect(screen.getByTestId('popover-display-name').textContent).toBe('Bob');
    });

    // Behavior 10: Escape closes popover in MessageList
    test('pressing Escape closes the avatar popover in MessageList', async () => {
      render(<MessageList channelId="c1" />);
      const avatarButton = screen.getByRole('button', { name: /alice/i });
      await userEvent.click(avatarButton);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Behavior 11: collapsed spacer is not interactive
    test('collapsed message row spacer is not interactive and does not open a popover', async () => {
      useMessageStore.setState({
        messages: {
          c1: [
            { id: 'm1', channelId: 'c1', content: 'First', createdAt: '2024-01-01T12:00:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
            { id: 'm2', channelId: 'c1', content: 'Second', createdAt: '2024-01-01T12:02:00.000Z', author: { id: 'u1', displayName: 'Alice' } },
          ],
        },
        sendError: null, cursors: {}, hasMore: {}, historyLoading: {}, historyError: {},
      });

      render(<MessageList channelId="c1" />);

      // Only 1 avatar button — the collapsed row has a spacer div, not a button
      const avatarButtons = screen.getAllByRole('button', { name: /avatar/i });
      expect(avatarButtons).toHaveLength(1);

      // Clicking the spacer div does not open a popover
      const spacer = screen.getByTestId('collapsed-spacer');
      await userEvent.click(spacer);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Behavior 12: keyboard — Enter opens popover
    test('avatar button opens popover on Enter key press', async () => {
      const user = userEvent.setup();
      render(<MessageList channelId="c1" />);
      const avatarButton = screen.getByRole('button', { name: /alice/i });
      avatarButton.focus();
      await user.keyboard('{Enter}');
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    // Behavior 13: focus returns to avatar button on Escape
    test('focus returns to the avatar button when Escape closes the popover', async () => {
      const user = userEvent.setup();
      render(<MessageList channelId="c1" />);
      const avatarButton = screen.getByRole('button', { name: /alice/i });
      avatarButton.focus();
      await user.keyboard('{Enter}');
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(document.activeElement).toBe(avatarButton);
    });

    // Moderate risk: unmounting with open popover does not throw
    test('unmounting MessageList with an open popover does not throw', async () => {
      const { unmount } = render(<MessageList channelId="c1" />);
      const avatarButton = screen.getByRole('button', { name: /alice/i });
      await userEvent.click(avatarButton);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(() => unmount()).not.toThrow();
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
