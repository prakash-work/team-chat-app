import { type ApiError, throwApiError } from './http.js';

export interface ChannelResponse {
  id: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  createdAt: string;
}

export interface GetTeamChannelsResponse {
  channels: ChannelResponse[];
}

export async function getTeamChannels(teamId: string): Promise<GetTeamChannelsResponse> {
  const response = await fetch(`/api/teams/${teamId}/channels`, {
    credentials: 'include',
  });

  if (!response.ok) {
    const body: ApiError = await response.json();
    throwApiError(body, response.status);
  }

  return response.json();
}
