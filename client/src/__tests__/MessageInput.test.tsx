import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MessageInput from '../components/MessageInput';

describe('MessageInput', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
