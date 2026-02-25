import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import CreateTeamPage from '../pages/CreateTeamPage';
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

describe('CreateTeamPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('submits team name and navigates to / on success', async () => {
    const user = userEvent.setup();
    vi.mocked(teamApi.createTeam).mockResolvedValue({
      team: { id: '1', name: 'My Team', createdAt: new Date().toISOString(), ownerId: 'u1' },
      defaultChannel: { id: 'c1', name: 'general', teamId: '1' },
    });

    render(
      <MemoryRouter>
        <CreateTeamPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/team name/i), 'My Team');
    await user.click(screen.getByRole('button', { name: /create team/i }));

    await waitFor(() => {
      expect(teamApi.createTeam).toHaveBeenCalledWith({ name: 'My Team' });
    });

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  test('shows validation error when team name is empty', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <CreateTeamPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /create team/i }));

    await waitFor(() => {
      expect(screen.getByText(/team name.*required/i)).toBeInTheDocument();
    });
    expect(teamApi.createTeam).not.toHaveBeenCalled();
  });

  test('displays server error message when createTeam fails', async () => {
    const user = userEvent.setup();
    vi.mocked(teamApi.createTeam).mockRejectedValue(new Error('Something went wrong'));

    render(
      <MemoryRouter>
        <CreateTeamPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/team name/i), 'My Team');
    await user.click(screen.getByRole('button', { name: /create team/i }));

    await waitFor(() => {
      expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    });
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  test('shows loading state while submitting', async () => {
    const user = userEvent.setup();
    vi.mocked(teamApi.createTeam).mockImplementation(() => new Promise(() => {}));

    render(
      <MemoryRouter>
        <CreateTeamPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/team name/i), 'My Team');
    await user.click(screen.getByRole('button', { name: /create team/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /creating/i })).toBeDisabled();
    });
  });

  test('create team form has semantic HTML and accessible input', () => {
    const { container } = render(
      <MemoryRouter>
        <CreateTeamPage />
      </MemoryRouter>
    );

    expect(container.querySelector('form')).toBeInTheDocument();
    expect(screen.getByLabelText(/team name/i)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: /create team/i });
    expect(button).toHaveAttribute('type', 'submit');
  });
});
