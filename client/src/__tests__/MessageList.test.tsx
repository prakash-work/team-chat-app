import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MessageList from '../components/MessageList';
import { useMessageStore } from '../store/messageStore';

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
      expect(screen.getByText(/loading older messages/i)).toBeInTheDocument();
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
});
