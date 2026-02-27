import { describe, test, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import TypingIndicator from '../components/TypingIndicator';
import { useTypingStore } from '../store/typingStore';

beforeEach(() => {
  useTypingStore.setState({ typing: {} });
});

describe('TypingIndicator', () => {
  test('renders an empty container when no users are typing in the channel', () => {
    render(<TypingIndicator channelId="c1" currentUserId="u0" />);
    expect(screen.getByTestId('typing-indicator')).toBeInTheDocument();
    expect(screen.getByTestId('typing-indicator').textContent).toBe('');
  });

  test('shows "Name is typing..." when exactly one other user is typing', () => {
    useTypingStore.setState({ typing: { c1: [{ userId: 'u1', displayName: 'Alice' }] } });
    render(<TypingIndicator channelId="c1" currentUserId="u0" />);
    expect(screen.getByText('Alice is typing...')).toBeInTheDocument();
  });

  test('shows "Name1 and Name2 are typing..." when exactly two other users are typing', () => {
    useTypingStore.setState({
      typing: { c1: [{ userId: 'u1', displayName: 'Alice' }, { userId: 'u2', displayName: 'Bob' }] },
    });
    render(<TypingIndicator channelId="c1" currentUserId="u0" />);
    expect(screen.getByText('Alice and Bob are typing...')).toBeInTheDocument();
  });

  test('shows "Several people are typing..." when three or more other users are typing', () => {
    useTypingStore.setState({
      typing: {
        c1: [
          { userId: 'u1', displayName: 'Alice' },
          { userId: 'u2', displayName: 'Bob' },
          { userId: 'u3', displayName: 'Carol' },
        ],
      },
    });
    render(<TypingIndicator channelId="c1" currentUserId="u0" />);
    expect(screen.getByText('Several people are typing...')).toBeInTheDocument();
  });

  test("does not show a typing notice for the current user's own typing activity", () => {
    useTypingStore.setState({ typing: { c1: [{ userId: 'u0', displayName: 'CurrentUser' }] } });
    render(<TypingIndicator channelId="c1" currentUserId="u0" />);
    expect(screen.getByTestId('typing-indicator').textContent).toBe('');
  });

  test('typing indicator container is always present in the DOM with correct design token styles', () => {
    render(<TypingIndicator channelId="c1" currentUserId="u0" />);
    const el = screen.getByTestId('typing-indicator') as HTMLElement;
    expect(el).toBeInTheDocument();
    expect(el.style.fontSize).toBe('var(--text-xs)');
    expect(el.style.color).toBe('var(--color-neutral-500)');
    expect(el.style.paddingTop).toBe('var(--space-2)');
    expect(el.style.paddingBottom).toBe('var(--space-2)');
  });

  test('TypingIndicator renders empty container gracefully when channelId is empty string', () => {
    render(<TypingIndicator channelId="" currentUserId="u0" />);
    const el = screen.getByTestId('typing-indicator');
    expect(el).toBeInTheDocument();
    expect(el.textContent).toBe('');
  });

  test('correctly excludes currentUserId from the middle of a multi-user typing list', () => {
    useTypingStore.setState({
      typing: {
        c1: [
          { userId: 'u1', displayName: 'Alice' },
          { userId: 'u0', displayName: 'Me' },
          { userId: 'u2', displayName: 'Bob' },
        ],
      },
    });
    render(<TypingIndicator channelId="c1" currentUserId="u0" />);
    expect(screen.getByText('Alice and Bob are typing...')).toBeInTheDocument();
  });
});
