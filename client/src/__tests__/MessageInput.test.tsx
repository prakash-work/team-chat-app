import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MessageInput from '../components/MessageInput';

describe('MessageInput', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('outer wrapper has data-testid for safe-area padding (env() not verifiable in jsdom)', () => {
    render(<MessageInput channelName="general" onSend={vi.fn()} />);
    // jsdom does not support env() CSS functions — it strips them when set via style object.
    // The composer wrapper is identified by data-testid so the implementation is verifiable,
    // and the paddingBottom: 'env(safe-area-inset-bottom, 0px)' is set in the source.
    const wrapper = screen.getByTestId('composer-wrapper');
    expect(wrapper).toBeInTheDocument();
    // Verify the border-top style that confirms this is the outer wrapper
    expect(wrapper.style.borderTop).toBeTruthy();
  });

  test('textarea has full width and box-sizing border-box to prevent overflow', () => {
    render(<MessageInput channelName="general" onSend={vi.fn()} />);
    const textarea = screen.getByPlaceholderText('Message #general');
    expect(textarea.style.width).toBe('100%');
    expect(textarea.style.boxSizing).toBe('border-box');
  });

  test('renders textarea with placeholder matching the channel name', () => {
    render(<MessageInput channelName="general" onSend={() => {}} />);
    expect(screen.getByPlaceholderText('Message #general')).toBeInTheDocument();
  });

  test('send button is disabled when textarea is empty', () => {
    render(<MessageInput channelName="general" onSend={() => {}} />);
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled();
  });

  test('send button becomes enabled when textarea has non-empty content', async () => {
    const user = userEvent.setup();
    render(<MessageInput channelName="general" onSend={() => {}} />);
    await user.type(screen.getByPlaceholderText('Message #general'), 'Hello');
    expect(screen.getByRole('button', { name: /send/i })).not.toBeDisabled();
  });

  test('calls onSend and clears textarea when Enter is pressed', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<MessageInput channelName="general" onSend={onSend} />);
    await user.type(screen.getByPlaceholderText('Message #general'), 'Hello');
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledWith('Hello');
    expect(screen.getByPlaceholderText('Message #general')).toHaveValue('');
  });

  test('inserts a newline and does not call onSend when Shift+Enter is pressed', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<MessageInput channelName="general" onSend={onSend} />);
    await user.type(screen.getByPlaceholderText('Message #general'), 'Hello');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Message #general')).toHaveValue('Hello\n');
  });

  test('calls onSend and clears textarea when send button is clicked', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<MessageInput channelName="general" onSend={onSend} />);
    await user.type(screen.getByPlaceholderText('Message #general'), 'Button click test');
    await user.click(screen.getByRole('button', { name: /send/i }));
    expect(onSend).toHaveBeenCalledWith('Button click test');
    expect(screen.getByPlaceholderText('Message #general')).toHaveValue('');
  });

  test('does not call onSend when content is whitespace-only', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<MessageInput channelName="general" onSend={onSend} />);
    await user.type(screen.getByPlaceholderText('Message #general'), '   ');
    await user.keyboard('{Enter}');
    expect(onSend).not.toHaveBeenCalled();
  });

  test('displays inline error from sendError prop without clearing the textarea', async () => {
    const user = userEvent.setup();
    render(<MessageInput channelName="general" onSend={() => {}} sendError="Message too long" />);
    await user.type(screen.getByPlaceholderText('Message #general'), 'Some content');
    expect(screen.getByText('Message too long')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Message #general')).toHaveValue('Some content');
  });

  test('send button is disabled with 0.5 opacity when isConnected is false', () => {
    render(<MessageInput channelName="general" onSend={vi.fn()} isConnected={false} />);
    const button = screen.getByRole('button', { name: /send/i });
    expect(button).toBeDisabled();
    expect(button.style.opacity).toBe('0.5');
  });

  test('textarea remains editable when isConnected is false', () => {
    render(<MessageInput channelName="general" onSend={vi.fn()} isConnected={false} />);
    const textarea = screen.getByRole('textbox');
    expect(textarea).not.toBeDisabled();
  });

  test('send button is re-enabled when isConnected changes to true and content is present', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<MessageInput channelName="general" onSend={vi.fn()} isConnected={false} />);
    const textarea = screen.getByRole('textbox');
    await user.type(textarea, 'Hello');
    const button = screen.getByRole('button', { name: /send/i });
    expect(button).toBeDisabled();
    rerender(<MessageInput channelName="general" onSend={vi.fn()} isConnected={true} />);
    expect(button).not.toBeDisabled();
  });
});

describe('typing event emission', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('calls onTypingStart when the first character is typed', () => {
    const onTypingStart = vi.fn();
    render(<MessageInput channelName="general" onSend={vi.fn()} onTypingStart={onTypingStart} onTypingStop={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: 'H' } });
    expect(onTypingStart).toHaveBeenCalledTimes(1);
  });

  test('calls onTypingStart only once during a continuous typing session', () => {
    const onTypingStart = vi.fn();
    render(<MessageInput channelName="general" onSend={vi.fn()} onTypingStart={onTypingStart} onTypingStop={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: 'H' } });
    fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: 'He' } });
    fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: 'Hel' } });
    expect(onTypingStart).toHaveBeenCalledTimes(1);
  });

  test('calls onTypingStop after 3 seconds of no typing', () => {
    const onTypingStop = vi.fn();
    render(<MessageInput channelName="general" onSend={vi.fn()} onTypingStart={vi.fn()} onTypingStop={onTypingStop} />);
    fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: 'H' } });
    act(() => vi.advanceTimersByTime(3000));
    expect(onTypingStop).toHaveBeenCalledTimes(1);
  });

  test('resets the 3-second debounce timer on each new keystroke', () => {
    const onTypingStop = vi.fn();
    render(<MessageInput channelName="general" onSend={vi.fn()} onTypingStart={vi.fn()} onTypingStop={onTypingStop} />);
    fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: 'H' } });
    act(() => vi.advanceTimersByTime(2000));
    fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: 'He' } });
    act(() => vi.advanceTimersByTime(2000));
    expect(onTypingStop).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1000));
    expect(onTypingStop).toHaveBeenCalledTimes(1);
  });

  test('calls onTypingStop immediately when the message is sent without waiting for the debounce', () => {
    const onTypingStop = vi.fn();
    render(<MessageInput channelName="general" onSend={vi.fn()} onTypingStart={vi.fn()} onTypingStop={onTypingStop} />);
    fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: 'Hello' } });
    fireEvent.keyDown(screen.getByPlaceholderText('Message #general'), { key: 'Enter', code: 'Enter' });
    expect(onTypingStop).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(3000));
    expect(onTypingStop).toHaveBeenCalledTimes(1);
  });

  test('does not call onTypingStop when send is attempted with whitespace-only content', () => {
    const onTypingStop = vi.fn();
    render(<MessageInput channelName="general" onSend={vi.fn()} onTypingStart={vi.fn()} onTypingStop={onTypingStop} />);
    fireEvent.change(screen.getByPlaceholderText('Message #general'), { target: { value: '   ' } });
    fireEvent.keyDown(screen.getByPlaceholderText('Message #general'), { key: 'Enter', code: 'Enter' });
    expect(onTypingStop).not.toHaveBeenCalled();
  });
});
