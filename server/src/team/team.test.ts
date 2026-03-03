import { describe, test, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { createTeamSchema, joinTeamSchema } from './team.validation.js';
import { createTeam, getUserTeam, validateAndConsumeInviteCode, joinTeamWithCode } from './team.service.js';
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

  test('joinTeamSchema accepts a valid 8-character code string', () => {
    const valid = joinTeamSchema.safeParse({ code: 'ABCD1234' });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.code).toBe('ABCD1234');
    }

    const empty = joinTeamSchema.safeParse({ code: '' });
    expect(empty.success).toBe(false);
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

describe('GET /api/teams/:teamId/invite-codes — role check', () => {
  beforeEach(resetDb);

  test('returns 403 when requester is not the team owner', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-get-rolecheck@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const memberRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'member-get-rolecheck@test.com', password: 'Password1!', displayName: 'Member' });
    const memberToken = memberRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');
    const memberId = memberRes.body.user.id;

    await testPrisma.teamMember.create({ data: { userId: memberId, teamId, role: 'MEMBER' } });

    const res = await request(app)
      .get(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${memberToken}`);

    expect(res.status).toBe(403);
  });
});

describe('DELETE /api/teams/:teamId/invite-codes/:id — role check', () => {
  beforeEach(resetDb);

  test('returns 403 when requester is not the team owner', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-del-rolecheck@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const memberRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'member-del-rolecheck@test.com', password: 'Password1!', displayName: 'Member' });
    const memberToken = memberRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');
    const memberId = memberRes.body.user.id;

    await testPrisma.teamMember.create({ data: { userId: memberId, teamId, role: 'MEMBER' } });

    const res = await request(app)
      .delete(`/api/teams/${teamId}/invite-codes/some-id`)
      .set('Cookie', `accessToken=${memberToken}`);

    expect(res.status).toBe(403);
  });
});

describe('POST /api/teams/:teamId/invite-codes — happy path', () => {
  beforeEach(resetDb);

  test('returns 201 with an invite code object when owner creates a multi-use code with no expiry', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-happypath@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ maxUses: null, expiresAt: null });

    expect(res.status).toBe(201);
    expect(res.body.inviteCode.id).toBeDefined();
    expect(res.body.inviteCode.code).toMatch(/^[A-Z0-9]{8}$/);
    expect(res.body.inviteCode.maxUses).toBeNull();
    expect(res.body.inviteCode.useCount).toBe(0);
    expect(res.body.inviteCode.expiresAt).toBeNull();
    expect(res.body.inviteCode.createdAt).toBeDefined();
  });

  test('returns 201 with maxUses: 1 when owner creates a single-use code', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-singleuse@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ maxUses: 1, expiresAt: null });

    expect(res.status).toBe(201);
    expect(res.body.inviteCode.maxUses).toBe(1);
  });

  test('returns 201 with expiresAt set when owner provides an expiry date', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-expiry@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const res = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ maxUses: null, expiresAt: futureDate });

    expect(res.status).toBe(201);
    expect(res.body.inviteCode.expiresAt).toBeDefined();
    const returnedTime = new Date(res.body.inviteCode.expiresAt).getTime();
    const expectedTime = new Date(futureDate).getTime();
    expect(Math.abs(returnedTime - expectedTime)).toBeLessThan(1000);
  });
});

describe('POST /api/teams/:teamId/invite-codes — role check', () => {
  beforeEach(resetDb);

  test('returns 403 when requester is a MEMBER not an OWNER', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-rolecheck@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const memberRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'member-rolecheck@test.com', password: 'Password1!', displayName: 'Member' });
    const memberToken = memberRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');
    const memberId = memberRes.body.user.id;

    await testPrisma.teamMember.create({ data: { userId: memberId, teamId, role: 'MEMBER' } });

    const res = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${memberToken}`)
      .send({ maxUses: null, expiresAt: null });

    expect(res.status).toBe(403);
  });

  test('returns 403 when requester is not a member of the team at all', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-nomember@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const outsiderRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'outsider-rolecheck@test.com', password: 'Password1!', displayName: 'Outsider' });
    const outsiderToken = outsiderRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${outsiderToken}`)
      .send({ maxUses: null, expiresAt: null });

    expect(res.status).toBe(403);
  });
});

describe('Invite Code endpoints — auth guard', () => {
  test('POST returns 401 when not authenticated', async () => {
    const res = await request(app).post('/api/teams/some-id/invite-codes').send({});
    expect(res.status).toBe(401);
  });

  test('GET returns 401 when not authenticated', async () => {
    const res = await request(app).get('/api/teams/some-id/invite-codes');
    expect(res.status).toBe(401);
  });

  test('DELETE returns 401 when not authenticated', async () => {
    const res = await request(app).delete('/api/teams/some-id/invite-codes/some-code-id');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/teams/:teamId/invite-codes — validation', () => {
  beforeEach(resetDb);

  test('returns 400 when expiresAt is not a valid ISO 8601 date string', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-datevalidation@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ maxUses: null, expiresAt: 'not-a-date' });

    expect(res.status).toBe(400);
  });

  test('returns 400 when maxUses is 0 or negative', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-maxusesval@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const resZero = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ maxUses: 0, expiresAt: null });
    expect(resZero.status).toBe(400);

    const resNeg = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ maxUses: -1, expiresAt: null });
    expect(resNeg.status).toBe(400);
  });
});

describe('GET /api/teams/:teamId/invite-codes', () => {
  beforeEach(resetDb);

  test('returns 200 with only non-revoked invite codes, including all expected fields', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-list@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');
    const ownerId = ownerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    await testPrisma.inviteCode.create({
      data: { teamId, createdById: ownerId, code: 'ACTIVE01', maxUses: null, revokedAt: null },
    });
    await testPrisma.inviteCode.create({
      data: { teamId, createdById: ownerId, code: 'REVOKED1', maxUses: null, revokedAt: new Date() },
    });

    const res = await request(app)
      .get(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.inviteCodes).toHaveLength(1);
    expect(res.body.inviteCodes[0].code).toBe('ACTIVE01');
    expect(res.body.inviteCodes[0]).toHaveProperty('id');
    expect(res.body.inviteCodes[0]).toHaveProperty('maxUses');
    expect(res.body.inviteCodes[0]).toHaveProperty('useCount');
    expect(res.body.inviteCodes[0]).toHaveProperty('expiresAt');
    expect(res.body.inviteCodes[0]).toHaveProperty('revokedAt');
    expect(res.body.inviteCodes[0]).toHaveProperty('createdAt');
  });

  test('includes exhausted codes (useCount equals maxUses) in the listing', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-exhausted@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');
    const ownerId = ownerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    await testPrisma.inviteCode.create({
      data: { teamId, createdById: ownerId, code: 'EXHAUS1', maxUses: 1, useCount: 1, revokedAt: null },
    });

    const res = await request(app)
      .get(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.inviteCodes).toHaveLength(1);
    expect(res.body.inviteCodes[0].useCount).toBe(1);
    expect(res.body.inviteCodes[0].maxUses).toBe(1);
  });

  test('GET returns 200 with empty array when owner has no invite codes', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-empty@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const res = await request(app)
      .get(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.inviteCodes).toEqual([]);
  });
});

describe('DELETE /api/teams/:teamId/invite-codes/:id', () => {
  beforeEach(resetDb);

  test('returns 200 and sets revokedAt when owner revokes a valid invite code', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-revoke@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');
    const ownerId = ownerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const code = await testPrisma.inviteCode.create({
      data: { teamId, createdById: ownerId, code: 'TOREVOK1', maxUses: null, revokedAt: null },
    });

    const res = await request(app)
      .delete(`/api/teams/${teamId}/invite-codes/${code.id}`)
      .set('Cookie', `accessToken=${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.inviteCode.id).toBe(code.id);
    expect(res.body.inviteCode.revokedAt).not.toBeNull();

    const listRes = await request(app)
      .get(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`);
    expect(listRes.body.inviteCodes).toHaveLength(0);
  });

  test('returns 400 when attempting to revoke an already-revoked code', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-alreadyrevoked@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');
    const ownerId = ownerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const code = await testPrisma.inviteCode.create({
      data: { teamId, createdById: ownerId, code: 'ALREVOK1', maxUses: null, revokedAt: new Date() },
    });

    const res = await request(app)
      .delete(`/api/teams/${teamId}/invite-codes/${code.id}`)
      .set('Cookie', `accessToken=${ownerToken}`);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Code has already been revoked');
  });

  test('returns 404 when the invite code does not belong to the specified team', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-wrongteam@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');
    const ownerId = ownerRes.body.user.id;

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const otherUser = await testPrisma.user.create({
      data: { email: 'other-wrongteam@test.com', password: 'hashed', displayName: 'Other' },
    });
    const otherTeam = await testPrisma.team.create({ data: { name: 'Other Team', ownerId: otherUser.id } });
    const otherCode = await testPrisma.inviteCode.create({
      data: { teamId: otherTeam.id, createdById: ownerId, code: 'OTHRTEAM', maxUses: null },
    });

    const res = await request(app)
      .delete(`/api/teams/${teamId}/invite-codes/${otherCode.id}`)
      .set('Cookie', `accessToken=${ownerToken}`);

    expect(res.status).toBe(404);
  });
});

describe('Invite code edge cases', () => {
  beforeEach(resetDb);

  test('generated invite code is always exactly 8 characters', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-format@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post(`/api/teams/${teamId}/invite-codes`)
        .set('Cookie', `accessToken=${ownerToken}`)
        .send({ maxUses: null, expiresAt: null });
      expect(res.status).toBe(201);
      expect(res.body.inviteCode.code).toMatch(/^[A-Z0-9]{8}$/);
    }
  });

  test('generated invite codes are unique — two consecutive creates produce different codes', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'owner-unique@test.com', password: 'Password1!', displayName: 'Owner' });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      ?.split(';')[0]
      .replace('accessToken=', '');

    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Test Team' });
    const teamId = teamRes.body.team.id;

    const res1 = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ maxUses: null, expiresAt: null });
    const res2 = await request(app)
      .post(`/api/teams/${teamId}/invite-codes`)
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ maxUses: null, expiresAt: null });

    expect(res1.body.inviteCode.code).not.toBe(res2.body.inviteCode.code);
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

describe('validateAndConsumeInviteCode', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('throws BadRequestError when code does not exist', async () => {
    const user = await testPrisma.user.create({
      data: { email: 'user@test.com', password: 'hashed', displayName: 'User' },
    });

    await expect(
      validateAndConsumeInviteCode('NOTEXIST', user.id)
    ).rejects.toThrow(/invite code is invalid or has expired/i);
  });

  test('creates TeamMember with MEMBER role and increments useCount for a valid code', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-valid@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Valid Team', ownerId: owner.id },
    });
    const channel = await testPrisma.channel.create({
      data: { teamId: team.id, name: 'general', isDefault: true },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'VALID001',
        createdById: owner.id,
        maxUses: null,
        useCount: 0,
      },
    });
    const joiner = await testPrisma.user.create({
      data: { email: 'joiner-valid@test.com', password: 'hashed', displayName: 'Joiner' },
    });

    const result = await validateAndConsumeInviteCode(inviteCode.code, joiner.id);

    expect(result.team.id).toBe(team.id);
    expect(result.defaultChannel.isDefault).toBe(true);

    const member = await testPrisma.teamMember.findFirst({
      where: { userId: joiner.id, teamId: team.id },
    });
    expect(member).not.toBeNull();
    expect(member!.role).toBe('MEMBER');

    const updatedCode = await testPrisma.inviteCode.findUnique({ where: { id: inviteCode.id } });
    expect(updatedCode!.useCount).toBe(1);
  });

  test('increments useCount on each successful join for a multi-use code', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-multiuse@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Multi-use Team', ownerId: owner.id },
    });
    await testPrisma.channel.create({
      data: { teamId: team.id, name: 'general', isDefault: true },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'MULTI001',
        createdById: owner.id,
        maxUses: 3,
        useCount: 1,
      },
    });
    const joiner = await testPrisma.user.create({
      data: { email: 'joiner-multiuse@test.com', password: 'hashed', displayName: 'Joiner' },
    });

    await validateAndConsumeInviteCode(inviteCode.code, joiner.id);

    const updatedCode = await testPrisma.inviteCode.findUnique({ where: { id: inviteCode.id } });
    expect(updatedCode!.useCount).toBe(2);
  });

  test('rejects a single-use code after it has been consumed once', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-singleuse2@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Single-use Team 2', ownerId: owner.id },
    });
    await testPrisma.channel.create({
      data: { teamId: team.id, name: 'general', isDefault: true },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'SINGLE01',
        createdById: owner.id,
        maxUses: 1,
        useCount: 0,
      },
    });
    const user1 = await testPrisma.user.create({
      data: { email: 'user1-single@test.com', password: 'hashed', displayName: 'User 1' },
    });
    const user2 = await testPrisma.user.create({
      data: { email: 'user2-single@test.com', password: 'hashed', displayName: 'User 2' },
    });

    await validateAndConsumeInviteCode(inviteCode.code, user1.id);

    await expect(
      validateAndConsumeInviteCode(inviteCode.code, user2.id)
    ).rejects.toThrow(/invite code is invalid or has expired/i);
  });

  test('accepts a code with no expiry and no use limit', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-unlimited@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Unlimited Team', ownerId: owner.id },
    });
    await testPrisma.channel.create({
      data: { teamId: team.id, name: 'general', isDefault: true },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'UNLIMIT1',
        createdById: owner.id,
        expiresAt: null,
        maxUses: null,
        useCount: 5,
      },
    });
    const joiner = await testPrisma.user.create({
      data: { email: 'joiner-unlimited@test.com', password: 'hashed', displayName: 'Joiner' },
    });

    await expect(validateAndConsumeInviteCode(inviteCode.code, joiner.id)).resolves.not.toThrow();

    const updatedCode = await testPrisma.inviteCode.findUnique({ where: { id: inviteCode.id } });
    expect(updatedCode!.useCount).toBe(6);
  });

  test('throws BadRequestError when code has reached its maxUses limit', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-exhausted@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Test Team Exhausted', ownerId: owner.id },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'EXHAUST1',
        createdById: owner.id,
        maxUses: 1,
        useCount: 1,
      },
    });
    const joiner = await testPrisma.user.create({
      data: { email: 'joiner-exhausted@test.com', password: 'hashed', displayName: 'Joiner' },
    });

    await expect(
      validateAndConsumeInviteCode(inviteCode.code, joiner.id)
    ).rejects.toThrow(/invite code is invalid or has expired/i);
  });

  test('throws BadRequestError when code is expired', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-expired@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Test Team Expired', ownerId: owner.id },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'EXPIRED1',
        createdById: owner.id,
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    const joiner = await testPrisma.user.create({
      data: { email: 'joiner-expired@test.com', password: 'hashed', displayName: 'Joiner' },
    });

    await expect(
      validateAndConsumeInviteCode(inviteCode.code, joiner.id)
    ).rejects.toThrow(/invite code is invalid or has expired/i);
  });

  test('throws BadRequestError when code is revoked', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-revoked@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Test Team', ownerId: owner.id },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'REVOKED1',
        createdById: owner.id,
        revokedAt: new Date(),
      },
    });
    const joiner = await testPrisma.user.create({
      data: { email: 'joiner-revoked@test.com', password: 'hashed', displayName: 'Joiner' },
    });

    await expect(
      validateAndConsumeInviteCode(inviteCode.code, joiner.id)
    ).rejects.toThrow(/invite code is invalid or has expired/i);
  });
});

describe('Team Service -- joinTeamWithCode', () => {
  beforeEach(resetDb);

  test('throws ConflictError when user is already a team member', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-join@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Existing Team', ownerId: owner.id },
    });
    const existingMember = await testPrisma.user.create({
      data: { email: 'member-join@test.com', password: 'hashed', displayName: 'Member' },
    });
    await testPrisma.teamMember.create({
      data: { userId: existingMember.id, teamId: team.id, role: 'MEMBER' },
    });

    await expect(
      joinTeamWithCode(existingMember.id, 'ANYCODE1')
    ).rejects.toThrow(/you are already a member of this team/i);
  });

  test('adds user as MEMBER, increments useCount, and returns team and defaultChannel for a valid code', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-join2@test.com', password: 'hashed', displayName: 'Owner2' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Join Team', ownerId: owner.id },
    });
    const channel = await testPrisma.channel.create({
      data: { name: 'general', teamId: team.id, isDefault: true },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: { teamId: team.id, code: 'JOINCODE', createdById: owner.id, maxUses: null, useCount: 0 },
    });
    const joiner = await testPrisma.user.create({
      data: { email: 'joiner-svc@test.com', password: 'hashed', displayName: 'Joiner' },
    });

    const result = await joinTeamWithCode(joiner.id, inviteCode.code);

    expect(result.team!.id).toBe(team.id);
    expect(result.defaultChannel!.isDefault).toBe(true);

    const member = await testPrisma.teamMember.findFirst({ where: { userId: joiner.id } });
    expect(member?.role).toBe('MEMBER');

    const updated = await testPrisma.inviteCode.findUnique({ where: { id: inviteCode.id } });
    expect(updated?.useCount).toBe(1);
  });
});

describe('POST /api/teams/join', () => {
  beforeEach(resetDb);

  test('returns 401 when not authenticated', async () => {
    const res = await request(app).post('/api/teams/join').send({ code: 'ABCD1234' });
    expect(res.status).toBe(401);
  });

  test('returns 200 with team and defaultChannel when code is valid', async () => {
    // Create owner and team
    const ownerRes = await request(app).post('/api/auth/register').send({
      email: 'owner-join-route@test.com', password: 'Password1!', displayName: 'Owner',
    });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      .split(';')[0]
      .replace('accessToken=', '');
    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Join Test Team' });
    const teamId = teamRes.body.team.id;

    // Create an invite code via testPrisma
    const inviteCode = await testPrisma.inviteCode.create({
      data: { teamId, code: 'JOINTEST', createdById: ownerRes.body.user.id },
    });

    // Register joiner
    const joinerRes = await request(app).post('/api/auth/register').send({
      email: 'joiner-route@test.com', password: 'Password1!', displayName: 'Joiner',
    });
    const joinerToken = joinerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      .split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post('/api/teams/join')
      .set('Cookie', `accessToken=${joinerToken}`)
      .send({ code: inviteCode.code });

    expect(res.status).toBe(200);
    expect(res.body.team.id).toBe(teamId);
    expect(res.body.team.name).toBe('Join Test Team');
    expect(res.body.defaultChannel.name).toBe('general');
  });

  test('returns 400 with error message when invite code does not exist', async () => {
    const userRes = await request(app).post('/api/auth/register').send({
      email: 'nocode-user@test.com', password: 'Password1!', displayName: 'NoCode',
    });
    const token = userRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      .split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post('/api/teams/join')
      .set('Cookie', `accessToken=${token}`)
      .send({ code: 'NOTEXIST' });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/invite code is invalid or has expired/i);
  });

  test('returns 409 when user is already a member of a team', async () => {
    const userRes = await request(app).post('/api/auth/register').send({
      email: 'already-member@test.com', password: 'Password1!', displayName: 'Already',
    });
    const token = userRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      .split(';')[0]
      .replace('accessToken=', '');

    // Create a team (makes user an OWNER/MEMBER)
    await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${token}`)
      .send({ name: 'My Team' });

    const res = await request(app)
      .post('/api/teams/join')
      .set('Cookie', `accessToken=${token}`)
      .send({ code: 'ANYCODE1' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/you are already a member of this team/i);
  });

  test('returns 400 when invite code is revoked', async () => {
    const ownerRes = await request(app).post('/api/auth/register').send({
      email: 'owner-revoked@test.com', password: 'Password1!', displayName: 'Owner',
    });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      .split(';')[0]
      .replace('accessToken=', '');
    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Revoked Team' });

    const revokedCode = await testPrisma.inviteCode.create({
      data: { teamId: teamRes.body.team.id, code: 'REVOKEDX', createdById: ownerRes.body.user.id, revokedAt: new Date() },
    });

    const joinerRes = await request(app).post('/api/auth/register').send({
      email: 'joiner-ec1@test.com', password: 'Password1!', displayName: 'Joiner',
    });
    const joinerToken = joinerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      .split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post('/api/teams/join')
      .set('Cookie', `accessToken=${joinerToken}`)
      .send({ code: revokedCode.code });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/invite code is invalid or has expired/i);
  });

  test('returns 400 when invite code is exhausted (useCount equals maxUses)', async () => {
    const ownerRes = await request(app).post('/api/auth/register').send({
      email: 'owner-exhausted@test.com', password: 'Password1!', displayName: 'Owner',
    });
    const ownerToken = ownerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      .split(';')[0]
      .replace('accessToken=', '');
    const teamRes = await request(app)
      .post('/api/teams')
      .set('Cookie', `accessToken=${ownerToken}`)
      .send({ name: 'Exhausted Team' });

    const exhaustedCode = await testPrisma.inviteCode.create({
      data: { teamId: teamRes.body.team.id, code: 'EXHAUST1', createdById: ownerRes.body.user.id, maxUses: 1, useCount: 1 },
    });

    const joinerRes = await request(app).post('/api/auth/register').send({
      email: 'joiner-ec2@test.com', password: 'Password1!', displayName: 'Joiner',
    });
    const joinerToken = joinerRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      .split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post('/api/teams/join')
      .set('Cookie', `accessToken=${joinerToken}`)
      .send({ code: exhaustedCode.code });

    expect(res.status).toBe(400);
  });

  test('returns 400 when code field is missing from request body', async () => {
    const userRes = await request(app).post('/api/auth/register').send({
      email: 'nobody-ec3@test.com', password: 'Password1!', displayName: 'Nobody',
    });
    const token = userRes.headers['set-cookie']
      .find((c: string) => c.startsWith('accessToken='))
      .split(';')[0]
      .replace('accessToken=', '');

    const res = await request(app)
      .post('/api/teams/join')
      .set('Cookie', `accessToken=${token}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error.fields).toBeDefined();
  });
});
