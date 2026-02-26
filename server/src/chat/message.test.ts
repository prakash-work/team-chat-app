import { describe, test, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { testPrisma, resetDb } from '../test-helpers.js';
import app from '../app.js';
import { getChannelMessages } from './message.service.js';

describe('getChannelMessages service', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('returns messages in ascending createdAt order with hasMore=true when more exist', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'hist-user@test.com', password: 'hash', displayName: 'Hist User' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Hist Team', ownerId: user.id },
    });
    const channel = await testPrisma.channel.create({
      data: { name: 'general', teamId: team.id, isDefault: true },
    });

    // Seed 51 messages
    for (let i = 0; i < 51; i++) {
      await testPrisma.message.create({
        data: {
          channelId: channel.id,
          authorId: user.id,
          content: `Message ${i}`,
          createdAt: new Date(2024, 0, 1, 0, i, 0),
        },
      });
    }

    const result = await getChannelMessages({ channelId: channel.id, limit: 50 });

    expect(result.messages).toHaveLength(50);
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).toBe(result.messages[0].id);
    // Messages should be oldest-first (ascending order)
    const times = result.messages.map((m) => new Date(m.createdAt).getTime());
    for (let i = 1; i < times.length; i++) {
      expect(times[i]).toBeGreaterThanOrEqual(times[i - 1]);
    }
  });
});

describe('GET /api/channels/:channelId/messages', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
  });

  test('returns 200 with messages for authenticated team member', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'msg-hist@test.com', password: 'password123', displayName: 'Hist User' });
    const cookies: string[] = registerRes.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Hist Team' });
    const channelId = teamRes.body.defaultChannel.id;
    const userId = registerRes.body.user.id;

    await testPrisma.message.create({
      data: { channelId, authorId: userId, content: 'Hello history' },
    });
    await testPrisma.message.create({
      data: { channelId, authorId: userId, content: 'Second message' },
    });

    const res = await request(app)
      .get(`/api/channels/${channelId}/messages?limit=50`)
      .set('Cookie', cookies.join('; '));

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.messages)).toBe(true);
    expect(res.body.messages).toHaveLength(2);
    expect(res.body.hasMore).toBe(false);
    expect(res.body.nextCursor).toBeNull();
    const msg = res.body.messages[0];
    expect(msg.id).toBeTruthy();
    expect(msg.content).toBeTruthy();
    expect(msg.createdAt).toBeTruthy();
    expect(msg.author.id).toBeTruthy();
    expect(msg.author.displayName).toBeTruthy();
  });

  test('returns 401 when not authenticated', async () => {
    const res = await request(app).get('/api/channels/some-channel-id/messages');
    expect(res.status).toBe(401);
  });

  test('returns 403 when authenticated user is not a member of the channel team', async () => {
    const user1Res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-hist@test.com', password: 'password123', displayName: 'Owner' });
    const user1Cookies: string[] = user1Res.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', user1Cookies.join('; '))
      .send({ name: 'Private Team' });
    const channelId = teamRes.body.defaultChannel.id;

    const user2Res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'outsider-hist@test.com', password: 'password123', displayName: 'Outsider' });
    const user2Cookies: string[] = user2Res.headers['set-cookie'];

    const res = await request(app)
      .get(`/api/channels/${channelId}/messages`)
      .set('Cookie', user2Cookies.join('; '));

    expect(res.status).toBe(403);
  });

  test('returns the previous page of messages when before cursor is provided', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'cursor-hist@test.com', password: 'password123', displayName: 'Cursor User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const userId = registerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Cursor Team' });
    const channelId = teamRes.body.defaultChannel.id;

    // Seed 60 messages with known timestamps
    for (let i = 0; i < 60; i++) {
      await testPrisma.message.create({
        data: {
          channelId,
          authorId: userId,
          content: `Message ${i + 1}`,
          createdAt: new Date(2024, 0, 1, 0, i, 0),
        },
      });
    }

    // Fetch page 1 (most recent 50)
    const page1 = await request(app)
      .get(`/api/channels/${channelId}/messages?limit=50`)
      .set('Cookie', cookies.join('; '));

    expect(page1.status).toBe(200);
    expect(page1.body.messages).toHaveLength(50);
    expect(page1.body.hasMore).toBe(true);
    const cursor = page1.body.nextCursor;
    expect(cursor).toBeTruthy();

    // Fetch page 2 using before cursor
    const page2 = await request(app)
      .get(`/api/channels/${channelId}/messages?limit=50&before=${cursor}`)
      .set('Cookie', cookies.join('; '));

    expect(page2.status).toBe(200);
    expect(page2.body.messages).toHaveLength(10);
    expect(page2.body.hasMore).toBe(false);
    expect(page2.body.nextCursor).toBeNull();
  });

  test('returns 403 when channelId does not exist', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'noexist-hist@test.com', password: 'password123', displayName: 'NoExist User' });
    const cookies: string[] = registerRes.headers['set-cookie'];

    const res = await request(app)
      .get('/api/channels/00000000-0000-0000-0000-000000000000/messages')
      .set('Cookie', cookies.join('; '));

    expect(res.status).toBe(403);
  });

  test('returns 200 with empty messages array when limit is 0', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'limit0-hist@test.com', password: 'password123', displayName: 'Limit User' });
    const cookies: string[] = registerRes.headers['set-cookie'];

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Limit Team' });
    const channelId = teamRes.body.defaultChannel.id;

    const res = await request(app)
      .get(`/api/channels/${channelId}/messages?limit=0`)
      .set('Cookie', cookies.join('; '));

    expect(res.status).toBe(200);
    expect(res.body.messages).toHaveLength(0);
    expect(res.body.hasMore).toBe(false);
  });

  test('clamps limit to 100 when limit exceeds 100', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'clamp-hist@test.com', password: 'password123', displayName: 'Clamp User' });
    const cookies: string[] = registerRes.headers['set-cookie'];
    const userId = registerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', cookies.join('; '))
      .send({ name: 'Clamp Team' });
    const channelId = teamRes.body.defaultChannel.id;

    // Seed 110 messages
    for (let i = 0; i < 110; i++) {
      await testPrisma.message.create({
        data: {
          channelId,
          authorId: userId,
          content: `Message ${i + 1}`,
          createdAt: new Date(2024, 0, 1, 0, i, 0),
        },
      });
    }

    const res = await request(app)
      .get(`/api/channels/${channelId}/messages?limit=200`)
      .set('Cookie', cookies.join('; '));

    expect(res.status).toBe(200);
    // Clamped to 100
    expect(res.body.messages).toHaveLength(100);
    expect(res.body.hasMore).toBe(true);
  });
});
