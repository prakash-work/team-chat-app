import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CreateChannelModal from '../components/CreateChannelModal';
import { createChannel } from '../api/channel';

vi.mock('../api/channel');

const mockChannel = {
  id: 'c3',
  name: 'general-chat',
  description: null,
  isDefault: false,
  createdAt: '2026-01-01T00:00:00Z',
  createdById: 'u1',
};

describe('CreateChannelModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the modal with name input, description input, and submit button when isOpen is true', () => {
    render(
      <CreateChannelModal isOpen={true} teamId="t1" onClose={vi.fn()} onChannelCreated={vi.fn()} />
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText(/channel name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/description/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create channel/i })).toBeInTheDocument();
  });

  it('does not render the modal when isOpen is false', () => {
    render(
      <CreateChannelModal isOpen={false} teamId="t1" onClose={vi.fn()} onChannelCreated={vi.fn()} />
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('calls onClose when the close button is clicked', async () => {
    const onClose = vi.fn();
    render(<CreateChannelModal isOpen={true} teamId="t1" onClose={onClose} onChannelCreated={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('calls onClose when Escape key is pressed', async () => {
    const onClose = vi.fn();
    render(<CreateChannelModal isOpen={true} teamId="t1" onClose={onClose} onChannelCreated={vi.fn()} />);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows an inline error when the channel name is empty on submit', async () => {
    const onClose = vi.fn();
    render(<CreateChannelModal isOpen={true} teamId="t1" onClose={onClose} onChannelCreated={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /create channel/i }));
    expect(screen.getByText(/channel name is required/i)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows an inline error when the server returns 409', async () => {
    const onClose = vi.fn();
    vi.mocked(createChannel).mockRejectedValue(
      Object.assign(new Error('A channel with that name already exists'), { status: 409 })
    );
    render(<CreateChannelModal isOpen={true} teamId="t1" onClose={onClose} onChannelCreated={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/channel name/i), 'general');
    await userEvent.click(screen.getByRole('button', { name: /create channel/i }));
    await screen.findByText(/already exists/i);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('clears the inline error when the user edits the channel name after an error', async () => {
    render(<CreateChannelModal isOpen={true} teamId="t1" onClose={vi.fn()} onChannelCreated={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /create channel/i }));
    expect(screen.getByText(/channel name is required/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/channel name/i), 'a');
    expect(screen.queryByText(/channel name is required/i)).toBeNull();
  });

  it('calls onChannelCreated with the new channel and closes the modal on successful submission', async () => {
    vi.mocked(createChannel).mockResolvedValue({ channel: mockChannel });
    const onChannelCreated = vi.fn();
    const onClose = vi.fn();
    render(
      <CreateChannelModal isOpen={true} teamId="t1" onClose={onClose} onChannelCreated={onChannelCreated} />
    );
    await userEvent.type(screen.getByLabelText(/channel name/i), 'General Chat');
    await userEvent.click(screen.getByRole('button', { name: /create channel/i }));
    await waitFor(() => expect(onChannelCreated).toHaveBeenCalledWith(mockChannel));
    expect(onClose).toHaveBeenCalled();
    expect(createChannel).toHaveBeenCalledWith('t1', { name: 'General Chat', description: '' });
  });

  it('disables the submit button while the channel creation request is in flight', async () => {
    vi.mocked(createChannel).mockImplementation(() => new Promise(() => {}));
    render(<CreateChannelModal isOpen={true} teamId="t1" onClose={vi.fn()} onChannelCreated={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/channel name/i), 'test-channel');
    await userEvent.click(screen.getByRole('button', { name: /create channel/i }));
    expect(screen.getByRole('button', { name: /create channel/i })).toBeDisabled();
  });
});
