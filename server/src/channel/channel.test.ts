import { describe, test, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { testPrisma, resetDb } from '../test-helpers.js';
import app from '../app.js';
import { createChannel, markChannelRead, getTeamChannels } from './channel.service.js';

afterAll(async () => {
  await resetDb();
  await testPrisma.$disconnect();
});

describe('POST /api/teams/:teamId/channels', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('createChannel creates a new channel and returns it', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'creator@test.com', password: 'hash', displayName: 'Creator' },
    });
    const team = await testPrisma.team.create({
      data: {
        name: 'Test Team',
        ownerId: user.id,
        members: { create: { userId: user.id, role: 'OWNER' } },
      },
    });

    const channel = await createChannel({ teamId: team.id, name: 'new-channel', createdById: user.id });

    expect(channel.name).toBe('new-channel');
    expect(channel.isDefault).toBe(false);
    expect(channel.teamId).toBe(team.id);

    const dbChannel = await testPrisma.channel.findFirst({ where: { name: 'new-channel', teamId: team.id } });
    expect(dbChannel).not.toBeNull();
  });

  test('createChannel throws ConflictError when a channel with that name already exists in the team', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'creator2@test.com', password: 'hash', displayName: 'Creator2' },
    });
    const team = await testPrisma.team.create({
      data: {
        name: 'Test Team 2',
        ownerId: user.id,
        members: { create: { userId: user.id, role: 'OWNER' } },
      },
    });
    await testPrisma.channel.create({ data: { name: 'duplicate', teamId: team.id, isDefault: false } });

    await expect(createChannel({ teamId: team.id, name: 'duplicate', createdById: user.id }))
      .rejects.toMatchObject({ name: 'ConflictError' });
  });

  test('returns 201 with the created channel for an authenticated team member', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'channel-creator@test.com', password: 'password123', displayName: 'Channel Creator' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const userId = registerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Channel Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookies.join('; '))
      .send({ name: 'General Chat', description: 'The main channel' });

    expect(res.status).toBe(201);
    expect(res.body.channel.name).toBe('general-chat');
    expect(res.body.channel.description).toBe('The main channel');
    expect(res.body.channel.isDefault).toBe(false);
    expect(res.body.channel.id).toBeDefined();
    expect(res.body.channel.createdAt).toBeDefined();
    expect(res.body.channel.createdById).toBe(userId);
  });

  test('returns 400 when channel name is missing', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ch-missing@test.com', password: 'password123', displayName: 'User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookies.join('; '))
      .send({});

    expect(res.status).toBe(400);
  });

  test('returns 400 when channel name is empty string', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ch-empty@test.com', password: 'password123', displayName: 'User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookies.join('; '))
      .send({ name: '' });

    expect(res.status).toBe(400);
  });

  test('returns 401 when not authenticated', async () => {
    const res = await request(app)
      .post('/api/teams/some-team-id/channels')
      .send({ name: 'test' });
    expect(res.status).toBe(401);
  });

  test('returns 403 when authenticated user is not a member of the team', async () => {
    const reg1 = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ch-owner@test.com', password: 'password123', displayName: 'Owner' });
    const cookies1: string[] = reg1.headers['set-cookie'];

    const reg2 = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ch-outsider@test.com', password: 'password123', displayName: 'Outsider' });
    const cookies2: string[] = reg2.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies1.join('; '))
      .send({ name: 'Private Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookies2.join('; '))
      .send({ name: 'new-channel' });

    expect(res.status).toBe(403);
  });

  test('returns 409 when a channel with that name already exists', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ch-conflict@test.com', password: 'password123', displayName: 'User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Conflict Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookies.join('; '))
      .send({ name: 'general' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already exists/i);
  });

  test('returns 400 when channel name is all whitespace', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ch-whitespace@test.com', password: 'password123', displayName: 'User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookies.join('; '))
      .send({ name: '   ' });

    expect(res.status).toBe(400);
  });
});

describe('markChannelRead service', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('creates a ChannelReadState row when none exists', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'mark-read-1@test.com', password: 'hash', displayName: 'Mark Read 1' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Mark Team 1', ownerId: user.id, members: { create: { userId: user.id, role: 'OWNER' } } },
    });
    const channel = await testPrisma.channel.create({
      data: { name: 'read-channel', teamId: team.id, isDefault: true },
    });

    await markChannelRead(user.id, channel.id);

    const row = await testPrisma.channelReadState.findFirst({
      where: { userId: user.id, channelId: channel.id },
    });
    expect(row).not.toBeNull();
    expect(row!.lastReadAt).toBeInstanceOf(Date);
    const diff = Math.abs(new Date().getTime() - row!.lastReadAt.getTime());
    expect(diff).toBeLessThan(5000);
  });

  test('updates lastReadAt on an existing ChannelReadState row', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'mark-read-2@test.com', password: 'hash', displayName: 'Mark Read 2' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Mark Team 2', ownerId: user.id, members: { create: { userId: user.id, role: 'OWNER' } } },
    });
    const channel = await testPrisma.channel.create({
      data: { name: 'read-channel-2', teamId: team.id, isDefault: true },
    });
    const oldDate = new Date(Date.now() - 10 * 60 * 1000);
    await testPrisma.channelReadState.create({
      data: { userId: user.id, channelId: channel.id, lastReadAt: oldDate },
    });

    await markChannelRead(user.id, channel.id);

    const rows = await testPrisma.channelReadState.findMany({ where: { userId: user.id, channelId: channel.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].lastReadAt.getTime()).toBeGreaterThan(oldDate.getTime());
  });

  test('markChannelRead throws when channelId does not exist', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'mark-read-3@test.com', password: 'hash', displayName: 'Mark Read 3' },
    });

    await expect(markChannelRead(user.id, 'non-existent-channel-id')).rejects.toThrow();
  });
});

describe('getTeamChannels with unread counts', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('returns unreadCount 0 when user has read all messages', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'unread-0@test.com', password: 'hash', displayName: 'Unread Zero' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Unread Team 0', ownerId: user.id, members: { create: { userId: user.id, role: 'OWNER' } } },
    });
    const channel = await testPrisma.channel.create({
      data: { name: 'general', teamId: team.id, isDefault: true },
    });
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg1', createdAt: new Date('2026-01-01T10:00:00Z') } });
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg2', createdAt: new Date('2026-01-01T10:01:00Z') } });
    await testPrisma.channelReadState.create({
      data: { userId: user.id, channelId: channel.id, lastReadAt: new Date() },
    });

    const channels = await getTeamChannels(team.id, user.id);

    expect(channels[0].unreadCount).toBe(0);
  });

  test('returns correct unreadCount when user has partially read a channel', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'unread-partial@test.com', password: 'hash', displayName: 'Unread Partial' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Unread Team Partial', ownerId: user.id, members: { create: { userId: user.id, role: 'OWNER' } } },
    });
    const channel = await testPrisma.channel.create({
      data: { name: 'general', teamId: team.id, isDefault: true },
    });
    const readCutoff = new Date('2026-01-01T12:03:00Z');
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg1', createdAt: new Date('2026-01-01T12:00:00Z') } });
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg2', createdAt: new Date('2026-01-01T12:01:00Z') } });
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg3', createdAt: new Date('2026-01-01T12:02:00Z') } });
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg4', createdAt: new Date('2026-01-01T12:04:00Z') } });
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg5', createdAt: new Date('2026-01-01T12:05:00Z') } });
    await testPrisma.channelReadState.create({
      data: { userId: user.id, channelId: channel.id, lastReadAt: readCutoff },
    });

    const channels = await getTeamChannels(team.id, user.id);

    expect(channels[0].unreadCount).toBe(2);
  });

  test('returns total message count as unreadCount when user has no read state for the channel', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'unread-none@test.com', password: 'hash', displayName: 'Unread None' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Unread Team None', ownerId: user.id, members: { create: { userId: user.id, role: 'OWNER' } } },
    });
    const channel = await testPrisma.channel.create({
      data: { name: 'general', teamId: team.id, isDefault: true },
    });
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg1' } });
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg2' } });
    await testPrisma.message.create({ data: { channelId: channel.id, authorId: user.id, content: 'msg3' } });

    const channels = await getTeamChannels(team.id, user.id);

    expect(channels[0].unreadCount).toBe(3);
  });
});

describe('POST /api/channels/:channelId/read', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('returns 204 and upserts ChannelReadState for an authenticated team member', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'mark-route-1@test.com', password: 'password123', displayName: 'Mark Route 1' });
    const cookies: string[] = registerRes.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Mark Route Team' });
    const channelId = teamRes.body.team.defaultChannelId || (
      await testPrisma.channel.findFirst({ where: { teamId: teamRes.body.team.id } })
    )!.id;

    const res = await request(app)
      .post(`/api/channels/${channelId}/read`)
      .set('Cookie', cookies.join('; '));

    expect(res.status).toBe(204);

    const userId = registerRes.body.user.id;
    const row = await testPrisma.channelReadState.findFirst({ where: { userId, channelId } });
    expect(row).not.toBeNull();
  });

  test('returns 401 when not authenticated', async () => {
    const res = await request(app).post('/api/channels/some-channel-id/read');
    expect(res.status).toBe(401);
  });

  test('returns 403 when authenticated user is not a member of the channel team', async () => {
    const reg1 = await request(app)
      .post('/api/auth/register')
      .send({ email: 'mark-owner@test.com', password: 'password123', displayName: 'Owner' });
    const cookies1: string[] = reg1.headers['set-cookie'];

    const reg2 = await request(app)
      .post('/api/auth/register')
      .send({ email: 'mark-outsider@test.com', password: 'password123', displayName: 'Outsider' });
    const cookies2: string[] = reg2.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies1.join('; '))
      .send({ name: 'Owner Team' });
    const channelId = (await testPrisma.channel.findFirst({ where: { teamId: teamRes.body.team.id } }))!.id;

    const res = await request(app)
      .post(`/api/channels/${channelId}/read`)
      .set('Cookie', cookies2.join('; '));

    expect(res.status).toBe(403);
  });

  test('returns 404 when channel does not exist', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'mark-404@test.com', password: 'password123', displayName: 'Mark 404' });
    const cookies: string[] = registerRes.headers['set-cookie'];

    const res = await request(app)
      .post('/api/channels/nonexistent-channel-id/read')
      .set('Cookie', cookies.join('; '));

    expect(res.status).toBe(404);
  });

  test('mark-as-read is idempotent — returns 204 on repeated calls', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'mark-idem@test.com', password: 'password123', displayName: 'Mark Idem' });
    const cookies: string[] = registerRes.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Idem Team' });
    const channelId = (await testPrisma.channel.findFirst({ where: { teamId: teamRes.body.team.id } }))!.id;

    const res1 = await request(app).post(`/api/channels/${channelId}/read`).set('Cookie', cookies.join('; '));
    const res2 = await request(app).post(`/api/channels/${channelId}/read`).set('Cookie', cookies.join('; '));

    expect(res1.status).toBe(204);
    expect(res2.status).toBe(204);

    const userId = registerRes.body.user.id;
    const rows = await testPrisma.channelReadState.findMany({ where: { userId, channelId } });
    expect(rows).toHaveLength(1);
  });
});

describe('resetDb clears ChannelReadState', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('resetDb clears ChannelReadState rows', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'reset-test@test.com', password: 'hash', displayName: 'Reset Test' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Reset Team', ownerId: user.id, members: { create: { userId: user.id, role: 'OWNER' } } },
    });
    const channel = await testPrisma.channel.create({
      data: { name: 'reset-channel', teamId: team.id, isDefault: true },
    });
    await testPrisma.channelReadState.create({
      data: { userId: user.id, channelId: channel.id, lastReadAt: new Date() },
    });

    await resetDb();

    const rows = await testPrisma.channelReadState.findMany();
    expect(rows).toEqual([]);
  });
});

describe('GET /api/teams/:teamId/channels', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('returns 200 with channel list for authenticated team member', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@test.com', password: 'password123', displayName: 'Test User' });

    const cookie = registerRes.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookie)
      .send({ name: 'My Team' });

    const { team } = teamRes.body;

    const res = await request(app)
      .get(`/api/teams/${team.id}/channels`)
      .set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.channels)).toBe(true);
    expect(res.body.channels.length).toBe(1);
    expect(res.body.channels[0].name).toBe('general');
    expect(res.body.channels[0].isDefault).toBe(true);
    expect(res.body.channels[0].id).toBeDefined();
    expect(res.body.channels[0].createdAt).toBeDefined();
    expect(res.body.channels[0].description).toBeNull();
  });

  test('returns 401 when not authenticated', async () => {
    const res = await request(app).get('/api/teams/some-team-id/channels');
    expect(res.status).toBe(401);
  });

  test('returns only channels for the specified team', async () => {
    const reg1 = await request(app)
      .post('/api/auth/register')
      .send({ email: 'user1@test.com', password: 'password123', displayName: 'User One' });
    const cookie1 = reg1.headers['set-cookie'];

    const reg2 = await request(app)
      .post('/api/auth/register')
      .send({ email: 'user2@test.com', password: 'password123', displayName: 'User Two' });
    const cookie2 = reg2.headers['set-cookie'];

    const team1Res = await request(app)
      .post('/api/teams')
      .set('Cookie', cookie1)
      .send({ name: 'Team One' });
    const teamId1 = team1Res.body.team.id;

    await request(app)
      .post('/api/teams')
      .set('Cookie', cookie2)
      .send({ name: 'Team Two' });

    const res = await request(app)
      .get(`/api/teams/${teamId1}/channels`)
      .set('Cookie', cookie1);

    expect(res.status).toBe(200);
    expect(res.body.channels.length).toBe(1);
    expect(res.body.channels[0].name).toBe('general');
  });

  test('returns 403 when authenticated user is not a member of the team', async () => {
    const reg1 = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner@test.com', password: 'password123', displayName: 'Owner' });
    const cookie1 = reg1.headers['set-cookie'];

    const reg2 = await request(app)
      .post('/api/auth/register')
      .send({ email: 'outsider@test.com', password: 'password123', displayName: 'Outsider' });
    const cookie2 = reg2.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookie1)
      .send({ name: 'Private Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .get(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookie2);

    expect(res.status).toBe(403);
  });

  test('returns unreadCount field for each channel in the response', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'unread-field@test.com', password: 'password123', displayName: 'Unread Field' });
    const cookie = registerRes.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookie)
      .send({ name: 'Unread Field Team' });
    const teamId = teamRes.body.team.id;
    const channelId = (await testPrisma.channel.findFirst({ where: { teamId } }))!.id;
    const userId = registerRes.body.user.id;

    await testPrisma.message.create({ data: { channelId, authorId: userId, content: 'msg1' } });
    await testPrisma.message.create({ data: { channelId, authorId: userId, content: 'msg2' } });

    const res = await request(app)
      .get(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(res.body.channels[0].unreadCount).toBe(2);
  });

  test('returns unreadCount 0 after user has marked the channel as read', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'unread-zero@test.com', password: 'password123', displayName: 'Unread Zero' });
    const cookie = registerRes.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookie)
      .send({ name: 'Unread Zero Team' });
    const teamId = teamRes.body.team.id;
    const channelId = (await testPrisma.channel.findFirst({ where: { teamId } }))!.id;
    const userId = registerRes.body.user.id;

    await testPrisma.message.create({ data: { channelId, authorId: userId, content: 'msg1' } });
    await testPrisma.message.create({ data: { channelId, authorId: userId, content: 'msg2' } });

    await request(app)
      .post(`/api/channels/${channelId}/read`)
      .set('Cookie', cookie);

    const res = await request(app)
      .get(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(res.body.channels[0].unreadCount).toBe(0);
  });

  test('returns empty array when team has no channels', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@test.com', password: 'password123', displayName: 'Test User' });
    const cookie = registerRes.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookie)
      .send({ name: 'My Team' });
    const teamId = teamRes.body.team.id;

    await testPrisma.channel.deleteMany({ where: { teamId } });

    const res = await request(app)
      .get(`/api/teams/${teamId}/channels`)
      .set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(res.body.channels).toEqual([]);
  });
});
