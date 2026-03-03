import { type ApiError, throwApiError } from './http.js';

export interface TeamResponse {
  team: {
    id: string;
    name: string;
    createdAt: string;
    ownerId: string;
  };
  defaultChannel: {
    id: string;
    name: string;
    teamId: string;
  };
}

export interface GetUserTeamResponse {
  team: {
    id: string;
    name: string;
    createdAt: string;
    ownerId: string;
  } | null;
}

export async function createTeam(data: { name: string }): Promise<TeamResponse> {
  const response = await fetch('/api/teams', {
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

export interface JoinTeamResponse {
  team: { id: string; name: string };
  defaultChannel: { id: string; name: string };
}

export async function joinTeam(code: string): Promise<JoinTeamResponse> {
  const response = await fetch('/api/teams/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
    credentials: 'include',
  });

  if (!response.ok) {
    const body: ApiError = await response.json();
    throwApiError(body, response.status);
  }

  return response.json();
}

export async function getUserTeam(): Promise<GetUserTeamResponse> {
  const response = await fetch('/api/teams/me', {
    credentials: 'include',
  });

  if (!response.ok) {
    const body: ApiError = await response.json();
    throwApiError(body, response.status);
  }

  return response.json();
}
