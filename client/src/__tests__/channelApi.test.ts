import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createChannel, markChannelRead } from '../api/channel';

const mockChannel = {
  id: 'c1',
  name: 'design',
  description: 'Design work',
  isDefault: false,
  createdAt: '2026-01-01T00:00:00Z',
  createdById: 'u1',
};

describe('markChannelRead API', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('markChannelRead POSTs to the correct URL', async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: true, status: 204 } as Response);

    await markChannelRead('c1');

    expect(fetch).toHaveBeenCalledWith('/api/channels/c1/read', {
      method: 'POST',
      credentials: 'include',
    });
  });

  it('markChannelRead resolves on 204 response', async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: true, status: 204 } as Response);

    await expect(markChannelRead('c1')).resolves.toBeUndefined();
  });

  it('markChannelRead throws when server responds with 403', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 403,
      json: () => Promise.resolve({ error: { message: 'Forbidden' } }),
    } as Response);

    await expect(markChannelRead('c1')).rejects.toMatchObject({ status: 403 });
  });
});

describe('createChannel API', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('createChannel POSTs to the correct URL with the channel data', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ channel: mockChannel }),
    } as Response);

    await createChannel('team-1', { name: 'design', description: 'Design work' });

    expect(fetch).toHaveBeenCalledWith('/api/teams/team-1/channels', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'design', description: 'Design work' }),
    });
  });

  it('createChannel returns the channel on success', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ channel: mockChannel }),
    } as Response);

    const result = await createChannel('team-1', { name: 'design', description: 'Design work' });
    expect(result).toEqual({ channel: mockChannel });
  });

  it('createChannel throws with status 409 when the server returns 409', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 409,
      json: () => Promise.resolve({ error: { message: 'A channel with that name already exists' } }),
    } as Response);

    await expect(createChannel('team-1', { name: 'general' })).rejects.toMatchObject({ status: 409 });
  });
});
