import { describe, test, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { createTeamSchema } from './team.validation.js';
import { createTeam, getUserTeam } from './team.service.js';
import { createDefaultChannel } from '../channel/channel.service.js';
import { register } from '../auth/auth.service.js';
import { testPrisma, resetDb } from '../test-helpers.js';
import app from '../app.js';

afterAll(async () => {
  await resetDb();
  await testPrisma.$disconnect();
});

describe('Team Validation', () => {
  test('rejects team creation when name is empty', () => {
    const result = createTeamSchema.safeParse({ name: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const nameErrors = result.error.issues.filter((i) => i.path.includes('name'));
      expect(nameErrors.length).toBeGreaterThan(0);
    }
  });

  test('rejects team creation when name is whitespace only', () => {
    const result = createTeamSchema.safeParse({ name: '   ' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const nameErrors = result.error.issues.filter((i) => i.path.includes('name'));
      expect(nameErrors.length).toBeGreaterThan(0);
    }
  });

  test('accepts valid team name', () => {
    const result = createTeamSchema.safeParse({ name: 'My Team' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe('My Team');
    }
  });
});

describe('Channel Service -- createDefaultChannel', () => {
  beforeEach(resetDb);

  test('creates a #general channel with isDefault true for the given team', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'channel@test.com', password: 'hashed', displayName: 'Channel User' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Test Team', ownerId: user.id },
    });

    const channel = await createDefaultChannel(team.id);

    expect(channel.name).toBe('general');
    expect(channel.teamId).toBe(team.id);
    expect(channel.isDefault).toBe(true);

    const dbChannel = await testPrisma.channel.findFirst({ where: { teamId: team.id } });
    expect(dbChannel).not.toBeNull();
    expect(dbChannel!.name).toBe('general');
    expect(dbChannel!.isDefault).toBe(true);
  });
});

describe('Team Service -- createTeam', () => {
  beforeEach(resetDb);

  test('creates a team, adds creator as OWNER, and creates #general channel', async () => {
    const { user } = await register({ email: 'owner@test.com', password: 'Password1!', displayName: 'Owner' });
    const result = await createTeam({ userId: user.id, name: 'My Team' });

    expect(result.team.id).toBeDefined();
    expect(result.team.name).toBe('My Team');
    expect(result.team.ownerId).toBe(user.id);
    expect(result.team.createdAt).toBeDefined();
    expect(result.defaultChannel.name).toBe('general');
    expect(result.defaultChannel.teamId).toBe(result.team.id);
    expect(result.defaultChannel.isDefault).toBe(true);

    const member = await testPrisma.teamMember.findFirst({ where: { userId: user.id, teamId: result.team.id } });
    expect(member).not.toBeNull();
    expect(member!.role).toBe('OWNER');
  });
});

describe('Team Service -- getUserTeam', () => {
  beforeEach(resetDb);

  test('returns the team for a user who has one', async () => {
    const { user } = await register({ email: 'team-user@test.com', password: 'Password1!', displayName: 'Team User' });
    const { team } = await createTeam({ userId: user.id, name: 'My Team' });
    const result = await getUserTeam(user.id);
    expect(result).not.toBeNull();
    expect(result!.id).toBe(team.id);
    expect(result!.name).toBe('My Team');
  });

  test('returns null for a user who has no team', async () => {
    const { user } = await register({ email: 'noteam@test.com', password: 'Password1!', displayName: 'No Team' });
    const result = await getUserTeam(user.id);
    expect(result).toBeNull();
  });
});

describe('POST /api/teams', () => {
  beforeEach(resetDb);

  test('returns 201 with team and defaultChannel for authenticated user', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'teamcreator@test.com', password: 'Password1!', displayName: 'Team Creator' });
    const accessToken = registerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${accessToken}`)
      .send({ name: 'My Team' });

    expect(res.status).toBe(201);
    expect(res.body.team.id).toBeDefined();
    expect(res.body.team.name).toBe('My Team');
    expect(res.body.team.ownerId).toBe(registerRes.body.user.id);
    expect(res.body.team.createdAt).toBeDefined();
    expect(res.body.defaultChannel.name).toBe('general');
    expect(res.body.defaultChannel.teamId).toBe(res.body.team.id);
  });

  test('returns 401 when not authenticated', async () => {
    const res = await request(app).post('/api/teams').send({ name: 'My Team' });
    expect(res.status).toBe(401);
  });

  test('returns 400 when name is empty', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'teamval@test.com', password: 'Password1!', displayName: 'Val User' });
    const accessToken = registerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${accessToken}`)
      .send({ name: '' });

    expect(res.status).toBe(400);
    expect(res.body.error.fields).toBeDefined();
  });
});

describe('POST /api/teams -- edge cases', () => {
  beforeEach(resetDb);

  test('trims whitespace from team name', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'trim@test.com', password: 'Password1!', displayName: 'Trim User' });
    const accessToken = registerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${accessToken}`)
      .send({ name: '  My Team  ' });

    expect(res.status).toBe(201);
    expect(res.body.team.name).toBe('My Team');
  });

  test('returns 400 when name is missing from request body', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'nobody@test.com', password: 'Password1!', displayName: 'Nobody' });
    const accessToken = registerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${accessToken}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error.fields).toBeDefined();
  });

  test('a user cannot create more than one team', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'oneteam@test.com', password: 'Password1!', displayName: 'One Team' });
    const accessToken = registerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${accessToken}`)
      .send({ name: 'First Team' });

    const res = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${accessToken}`)
      .send({ name: 'Second Team' });

    expect(res.status).toBe(409);
  });
});

describe('GET /api/teams/me', () => {
  beforeEach(resetDb);

  test('returns the team for authenticated user with a team', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'meteam@test.com', password: 'Password1!', displayName: 'Me Team' });
    const accessToken = registerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${accessToken}`)
      .send({ name: 'My Team' });

    const res = await request(app)
      .get('/api/teams/me')
      .set('Cookie', `accessToken=${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.team.id).toBeDefined();
    expect(res.body.team.name).toBe('My Team');
  });

  test('returns null when authenticated user has no team', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'noteamme@test.com', password: 'Password1!', displayName: 'No Team' });
    const accessToken = registerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .get('/api/teams/me')
      .set('Cookie', `accessToken=${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.team).toBeNull();
  });

  test('returns 401 when not authenticated', async () => {
    const res = await request(app).get('/api/teams/me');
    expect(res.status).toBe(401);
  });
});
