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

export interface MessageItem {
  id: string;
  content: string;
  createdAt: string;
  author: { id: string; displayName: string };
}

export interface MessageHistoryResponse {
  messages: MessageItem[];
  hasMore: boolean;
  nextCursor: string | null;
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

export async function getChannelMessages(
  channelId: string,
  params: { limit: number; before?: string }
): Promise<MessageHistoryResponse> {
  let url = `/api/channels/${channelId}/messages?limit=${params.limit}`;
  if (params.before) {
    url += `&before=${params.before}`;
  }

  const response = await fetch(url, { credentials: 'include' });

  if (!response.ok) {
    const body: ApiError = await response.json();
    throwApiError(body, response.status);
  }

  return response.json();
}
