import { describe, test, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { testPrisma, resetDb } from '../test-helpers.js';
import app from '../app.js';

afterAll(async () => {
  await resetDb();
  await testPrisma.$disconnect();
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
