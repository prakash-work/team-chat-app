import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import NoTeamPage from '../pages/NoTeamPage';
import * as teamApi from '../api/team';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../api/team');

describe('NoTeamPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('renders Create a Team and Join with a Code options', () => {
    render(
      <MemoryRouter>
        <NoTeamPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: /create a team/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /join with a code/i })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/invite code/i)).not.toBeInTheDocument();
  });

  test('navigates to /create-team when Create a Team is clicked', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NoTeamPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /create a team/i }));

    expect(mockNavigate).toHaveBeenCalledWith('/create-team');
  });

  test('reveals the join form when Join with a Code is clicked', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NoTeamPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /join with a code/i }));

    expect(screen.getByPlaceholderText(/enter 8-character invite code/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^join$/i })).toBeInTheDocument();
  });

  test('calls joinTeam with the code and navigates to / on success', async () => {
    vi.mocked(teamApi.joinTeam).mockResolvedValue({
      team: { id: 't1', name: 'Acme' },
      defaultChannel: { id: 'c1', name: 'general' },
    });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NoTeamPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /join with a code/i }));
    await user.type(screen.getByPlaceholderText(/enter 8-character invite code/i), 'VALIDCOD');
    await user.click(screen.getByRole('button', { name: /^join$/i }));

    await waitFor(() => {
      expect(teamApi.joinTeam).toHaveBeenCalledWith('VALIDCOD');
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  test('displays inline error when joinTeam rejects', async () => {
    vi.mocked(teamApi.joinTeam).mockRejectedValue(new Error('Invite code is invalid or has expired'));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NoTeamPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /join with a code/i }));
    await user.type(screen.getByPlaceholderText(/enter 8-character invite code/i), 'BADCODE1');
    await user.click(screen.getByRole('button', { name: /^join$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/invite code is invalid or has expired/i);
    });
  });

  test('disables the Join button and shows loading state while submitting', async () => {
    vi.mocked(teamApi.joinTeam).mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NoTeamPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /join with a code/i }));
    await user.type(screen.getByPlaceholderText(/enter 8-character invite code/i), 'LOADTEST');
    await user.click(screen.getByRole('button', { name: /^join$/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /joining/i })).toBeDisabled();
    });
  });

  test('clears the error message when the user edits the code input after a failure', async () => {
    vi.mocked(teamApi.joinTeam).mockRejectedValue(new Error('Invite code is invalid or has expired'));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NoTeamPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /join with a code/i }));
    await user.type(screen.getByPlaceholderText(/enter 8-character invite code/i), 'BADCODE1');
    await user.click(screen.getByRole('button', { name: /^join$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    await user.type(screen.getByPlaceholderText(/enter 8-character invite code/i), 'X');

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('does not call joinTeam when code input is empty and Join is clicked', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NoTeamPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /join with a code/i }));
    await user.click(screen.getByRole('button', { name: /^join$/i }));

    expect(teamApi.joinTeam).not.toHaveBeenCalled();
    expect(screen.getByText(/invite code is required/i)).toBeInTheDocument();
  });
});
