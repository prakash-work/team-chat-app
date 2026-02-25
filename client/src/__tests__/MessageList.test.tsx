import { describe, test, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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
    expect(screen.getByRole('log').textContent).toBe('');
  });
});
