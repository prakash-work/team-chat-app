import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import RegisterPage from '../pages/RegisterPage';
import * as authApi from '../api/auth';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../api/auth');

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('submits registration form and navigates on success', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.registerUser).mockResolvedValue({
      user: { id: '1', email: 'test@example.com', displayName: 'Test User', createdAt: new Date().toISOString() },
    });

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'test@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.type(screen.getByLabelText(/display name/i), 'Test User');
    await user.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(authApi.registerUser).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        displayName: 'Test User',
      });
    });

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  test('displays server error when email is already taken', async () => {
    const user = userEvent.setup();
    const apiError = new Error('A user with this email already exists') as Error & { status: number };
    apiError.status = 409;
    vi.mocked(authApi.registerUser).mockRejectedValue(apiError);

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'taken@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.type(screen.getByLabelText(/display name/i), 'User');
    await user.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(screen.getByText(/already exists/i)).toBeInTheDocument();
    });
  });

  test('displays validation error from server', async () => {
    const user = userEvent.setup();
    const apiError = new Error('Validation failed') as Error & { status: number };
    apiError.status = 400;
    vi.mocked(authApi.registerUser).mockRejectedValue(apiError);

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'test@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.type(screen.getByLabelText(/display name/i), 'User');
    await user.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(screen.getByText(/validation failed/i)).toBeInTheDocument();
    });
  });

  test('shows validation error when email is empty and form is submitted', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.type(screen.getByLabelText(/display name/i), 'User');
    await user.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(screen.getByText(/email.*required/i)).toBeInTheDocument();
    });
    expect(authApi.registerUser).not.toHaveBeenCalled();
  });

  test('shows validation error when password is too short', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'test@example.com');
    await user.type(screen.getByLabelText(/password/i), 'short');
    await user.type(screen.getByLabelText(/display name/i), 'User');
    await user.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(screen.getByText(/password.*8/i)).toBeInTheDocument();
    });
    expect(authApi.registerUser).not.toHaveBeenCalled();
  });

  test('registration form uses semantic HTML elements', () => {
    const { container } = render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    expect(container.querySelector('form')).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText(/password/i)).toHaveAttribute('type', 'password');
    const button = screen.getByRole('button', { name: /sign up/i });
    expect(button).toHaveAttribute('type', 'submit');
  });

  test('inputs have accessible names', () => {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/display name/i)).toBeInTheDocument();
  });

  test('renders an optional invite code input', () => {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    const inviteCodeInput = screen.getByLabelText(/invite code/i);
    expect(inviteCodeInput).toBeInTheDocument();
    expect(inviteCodeInput).toHaveAttribute(
      'placeholder',
      expect.stringMatching(/optional/i)
    );
  });

  test('passes inviteCode to registerUser when the field is filled', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.registerUser).mockResolvedValue({
      user: { id: '1', email: 'test@example.com', displayName: 'Test User', createdAt: new Date().toISOString() },
    });

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'test@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.type(screen.getByLabelText(/display name/i), 'Test User');
    await user.type(screen.getByLabelText(/invite code/i), 'TESTCODE');
    await user.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(authApi.registerUser).toHaveBeenCalledWith(
        expect.objectContaining({ inviteCode: 'TESTCODE' })
      );
    });
  });

  test('displays invite code error when server rejects registration with 400', async () => {
    const user = userEvent.setup();
    const apiError = new Error('Invite code is invalid or has expired') as Error & { status: number };
    apiError.status = 400;
    vi.mocked(authApi.registerUser).mockRejectedValue(apiError);

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'test@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.type(screen.getByLabelText(/display name/i), 'Test User');
    await user.type(screen.getByLabelText(/invite code/i), 'BADCODE1');
    await user.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /invite code is invalid or has expired/i
      );
    });
  });
});
