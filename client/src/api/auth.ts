import { type ApiError, throwApiError } from './http.js';

interface RegisterData {
  email: string;
  password: string;
  displayName: string;
  inviteCode?: string;
}

interface LoginData {
  email: string;
  password: string;
}

interface UserResponse {
  user: {
    id: string;
    email: string;
    displayName: string;
    createdAt: string;
  };
  team?: { id: string; name: string };
  defaultChannel?: { id: string; name: string };
}

export async function registerUser(data: RegisterData): Promise<UserResponse> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    credentials: 'include',
  });

  if (!response.ok) {
    const body: ApiError = await response.json();
    throwApiError(body, response.status);
  }

  return response.json();
}

export async function loginUser(data: LoginData): Promise<UserResponse> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    credentials: 'include',
  });

  if (!response.ok) {
    const body: ApiError = await response.json();
    throwApiError(body, response.status);
  }

  return response.json();
}

export async function logoutUser(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export async function refreshSession(): Promise<UserResponse> {
  const response = await fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'include',
  });

  if (!response.ok) {
    const body: ApiError = await response.json();
    throwApiError(body, response.status);
  }

  return response.json();
}

export async function getCurrentUser(): Promise<UserResponse> {
  const response = await fetch('/api/auth/me', {
    credentials: 'include',
  });

  if (!response.ok) {
    const body: ApiError = await response.json();
    throwApiError(body, response.status);
  }

  return response.json();
}
