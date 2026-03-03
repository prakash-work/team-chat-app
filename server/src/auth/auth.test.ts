import { describe, test, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { registerSchema, loginSchema } from './auth.validation.js';
import { register, login } from './auth.service.js';
import { verifyAccessToken } from './auth.middleware.js';
import { AuthenticationError } from '../lib/errors.js';
import { testPrisma, resetDb } from '../test-helpers.js';
import app from '../app.js';

describe('Login Validation', () => {
  test('rejects login with invalid email format', () => {
    const result = loginSchema.safeParse({
      email: 'not-an-email',
      password: 'password123',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const emailErrors = result.error.issues.filter(
        (issue) => issue.path.includes('email')
      );
      expect(emailErrors.length).toBeGreaterThan(0);
    }
  });

  test('rejects login with empty password', () => {
    const result = loginSchema.safeParse({
      email: 'user@example.com',
      password: '',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const passwordErrors = result.error.issues.filter(
        (issue) => issue.path.includes('password')
      );
      expect(passwordErrors.length).toBeGreaterThan(0);
    }
  });

  test('accepts valid login input and normalizes email', () => {
    const result = loginSchema.safeParse({
      email: '  User@Example.COM  ',
      password: 'password123',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe('user@example.com');
    }
  });
});

describe('Login Service', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('returns user and tokens for valid credentials', async () => {
    await register({
      email: 'login@example.com',
      password: 'password123',
      displayName: 'Login User',
    });

    const result = await login({ email: 'login@example.com', password: 'password123' });

    expect(result.user.id).toBeDefined();
    expect(result.user.email).toBe('login@example.com');
    expect(result.user.displayName).toBe('Login User');
    expect(result.user.createdAt).toBeDefined();
    expect((result.user as any).password).toBeUndefined();
    expect(result.accessToken).toBeDefined();
    expect(result.refreshToken).toBeDefined();

    const accessPayload = jwt.verify(result.accessToken, process.env.JWT_ACCESS_SECRET!) as jwt.JwtPayload;
    expect(accessPayload.userId).toBe(result.user.id);

    const stored = await testPrisma.refreshToken.findFirst({ where: { userId: result.user.id } });
    expect(stored).not.toBeNull();
  });

  test('throws AuthenticationError when email does not exist', async () => {
    await expect(
      login({ email: 'noone@example.com', password: 'password123' })
    ).rejects.toThrow(/invalid.*credentials/i);
  });

  test('throws AuthenticationError when password is incorrect', async () => {
    await register({
      email: 'login@example.com',
      password: 'password123',
      displayName: 'Login User',
    });

    await expect(
      login({ email: 'login@example.com', password: 'wrongpassword' })
    ).rejects.toThrow(/invalid.*credentials/i);
  });
});

describe('Login API Endpoint', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('POST /api/auth/login returns 200 and sets auth cookies on success', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@example.com', password: 'password123', displayName: 'User' });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user@example.com', password: 'password123' });

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBeDefined();
    expect(response.body.user.email).toBe('user@example.com');
    expect(response.body.user.displayName).toBe('User');
    expect(response.body.user.createdAt).toBeDefined();
    expect(response.body.user.password).toBeUndefined();

    const cookies = response.headers['set-cookie'];
    expect(cookies).toBeDefined();
    const cookieStr = Array.isArray(cookies) ? cookies.join('; ') : cookies;
    expect(cookieStr).toContain('accessToken');
    expect(cookieStr).toContain('refreshToken');
    expect(cookieStr).toContain('HttpOnly');
  });

  test('POST /api/auth/login returns 401 for non-existent email', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'noone@example.com', password: 'password123' });

    expect(response.status).toBe(401);
    expect(response.body.error.message).toMatch(/invalid.*credentials/i);
  });

  test('POST /api/auth/login returns 401 for wrong password', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@example.com', password: 'password123', displayName: 'User' });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user@example.com', password: 'wrongpassword' });

    expect(response.status).toBe(401);
    expect(response.body.error.message).toMatch(/invalid.*credentials/i);
  });

  test('POST /api/auth/login returns 400 for invalid input', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: '', password: '' });

    expect(response.status).toBe(400);
    expect(response.body.error.fields).toBeDefined();
  });
});

describe('GET /api/auth/me', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('GET /api/auth/me returns user when authenticated', async () => {
    const registerResponse = await request(app)
      .post('/api/auth/register')
      .send({ email: 'me@example.com', password: 'password123', displayName: 'Me User' });

    const cookies = registerResponse.headers['set-cookie'];
    const cookieStr = Array.isArray(cookies) ? cookies.join('; ') : cookies;
    const accessTokenMatch = cookieStr.match(/accessToken=([^;]+)/);
    const accessToken = accessTokenMatch?.[1];

    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `accessToken=${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBeDefined();
    expect(response.body.user.email).toBe('me@example.com');
    expect(response.body.user.displayName).toBe('Me User');
    expect(response.body.user.password).toBeUndefined();
  });

  test('GET /api/auth/me returns 401 when no token is present', async () => {
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(401);
  });

  test('GET /api/auth/me returns 401 for invalid token', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'accessToken=garbage');
    expect(response.status).toBe(401);
  });
});

describe('POST /api/auth/refresh', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('POST /api/auth/refresh issues new tokens and revokes old refresh token', async () => {
    const registerResponse = await request(app)
      .post('/api/auth/register')
      .send({ email: 'refresh@example.com', password: 'password123', displayName: 'Refresh User' });

    const cookies = registerResponse.headers['set-cookie'];
    const cookieStr = Array.isArray(cookies) ? cookies.join('; ') : cookies;
    const oldRefreshTokenMatch = cookieStr.match(/refreshToken=([^;]+)/);
    const oldRefreshToken = oldRefreshTokenMatch?.[1];

    const response = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${oldRefreshToken}`);

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBeDefined();
    expect(response.body.user.email).toBe('refresh@example.com');

    const newCookies = response.headers['set-cookie'];
    const newCookieStr = Array.isArray(newCookies) ? newCookies.join('; ') : newCookies;
    const newRefreshTokenMatch = newCookieStr.match(/refreshToken=([^;]+)/);
    const newRefreshToken = newRefreshTokenMatch?.[1];

    expect(newRefreshToken).toBeDefined();
    expect(newRefreshToken).not.toBe(oldRefreshToken);

    const oldRecord = await testPrisma.refreshToken.findFirst({
      where: { token: decodeURIComponent(oldRefreshToken!) },
    });
    expect(oldRecord!.revokedAt).not.toBeNull();

    const newRecord = await testPrisma.refreshToken.findFirst({
      where: { token: decodeURIComponent(newRefreshToken!) },
    });
    expect(newRecord).not.toBeNull();
    expect(newRecord!.revokedAt).toBeNull();
  });

  test('POST /api/auth/refresh returns 401 for revoked token', async () => {
    const registerResponse = await request(app)
      .post('/api/auth/register')
      .send({ email: 'refresh2@example.com', password: 'password123', displayName: 'Refresh User 2' });

    const cookies = registerResponse.headers['set-cookie'];
    const cookieStr = Array.isArray(cookies) ? cookies.join('; ') : cookies;
    const oldRefreshTokenMatch = cookieStr.match(/refreshToken=([^;]+)/);
    const oldRefreshToken = oldRefreshTokenMatch?.[1];

    // First refresh — revokes old token
    await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${oldRefreshToken}`);

    // Try to use the revoked token again
    const response = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${oldRefreshToken}`);

    expect(response.status).toBe(401);
  });

  test('POST /api/auth/refresh returns 401 when no token is present', async () => {
    const response = await request(app).post('/api/auth/refresh');
    expect(response.status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('POST /api/auth/logout clears auth cookies', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'logout@example.com', password: 'password123', displayName: 'Logout User' });

    const response = await request(app).post('/api/auth/logout');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({});

    const cookies = response.headers['set-cookie'];
    const cookieStr = Array.isArray(cookies) ? cookies.join('; ') : (cookies || '');
    // Cookies should be cleared (maxAge=0 or expires in the past)
    expect(cookieStr).toMatch(/accessToken=;|accessToken=(%20)?;|Max-Age=0/i);
  });
});

describe('Edge Cases', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('POST /api/auth/login trims and lowercases email', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@example.com', password: 'password123', displayName: 'User' });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: '  User@Example.COM  ', password: 'password123' });

    expect(response.status).toBe(200);
  });

  test('POST /api/auth/login ignores extra fields in request body', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@example.com', password: 'password123', displayName: 'User' });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user@example.com', password: 'password123', isAdmin: true });

    expect(response.status).toBe(200);
    expect(response.body.user.isAdmin).toBeUndefined();
  });

  test('GET /api/auth/me returns 401 for expired access token', async () => {
    const expiredToken = jwt.sign(
      { userId: 'fake-id', jti: 'fake-jti' },
      process.env.JWT_ACCESS_SECRET!,
      { expiresIn: '0s' }
    );

    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `accessToken=${expiredToken}`);

    expect(response.status).toBe(401);
  });
});

describe('Registration Validation', () => {
  test('rejects registration with invalid email format', () => {
    const result = registerSchema.safeParse({
      email: 'not-an-email',
      password: 'password123',
      displayName: 'Test User',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const emailErrors = result.error.issues.filter(
        (issue) => issue.path.includes('email')
      );
      expect(emailErrors.length).toBeGreaterThan(0);
    }
  });

  test('rejects registration with empty display name', () => {
    const result = registerSchema.safeParse({
      email: 'user@example.com',
      password: 'password123',
      displayName: '',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const displayNameErrors = result.error.issues.filter(
        (issue) => issue.path.includes('displayName')
      );
      expect(displayNameErrors.length).toBeGreaterThan(0);
    }
  });

  test('rejects registration with password shorter than 8 characters', () => {
    const result = registerSchema.safeParse({
      email: 'user@example.com',
      password: '1234567',
      displayName: 'Test User',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const passwordErrors = result.error.issues.filter(
        (issue) => issue.path.includes('password')
      );
      expect(passwordErrors.length).toBeGreaterThan(0);
    }
  });

  test('accepts valid registration input', () => {
    const input = {
      email: 'user@example.com',
      password: 'password123',
      displayName: 'Test User',
    };
    const result = registerSchema.safeParse(input);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe('user@example.com');
      expect(result.data.password).toBe('password123');
      expect(result.data.displayName).toBe('Test User');
    }
  });

  test('registerSchema accepts an optional inviteCode string', () => {
    const withCode = registerSchema.safeParse({
      email: 'user@example.com',
      password: 'password123',
      displayName: 'Test User',
      inviteCode: 'ABC12345',
    });
    expect(withCode.success).toBe(true);
    if (withCode.success) {
      expect(withCode.data.inviteCode).toBe('ABC12345');
    }

    const withoutCode = registerSchema.safeParse({
      email: 'user@example.com',
      password: 'password123',
      displayName: 'Test User',
    });
    expect(withoutCode.success).toBe(true);
    if (withoutCode.success) {
      expect(withoutCode.data.inviteCode).toBeUndefined();
    }
  });
});

describe('Registration Service', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('stores refresh token in database after registration', async () => {
    const result = await register({
      email: 'refresh@example.com',
      password: 'password123',
      displayName: 'Refresh User',
    });

    const stored = await testPrisma.refreshToken.findFirst({ where: { userId: result.user.id } });
    expect(stored).not.toBeNull();
    expect(stored!.revokedAt).toBeNull();
  });

  test('rejects registration when email is already taken', async () => {
    await register({
      email: 'taken@example.com',
      password: 'password123',
      displayName: 'First User',
    });

    await expect(
      register({
        email: 'taken@example.com',
        password: 'password456',
        displayName: 'Second User',
      })
    ).rejects.toThrow(/email.*already/i);
  });

  test('returns access token and refresh token after successful registration', async () => {
    const result = await register({
      email: 'tokens@example.com',
      password: 'password123',
      displayName: 'Token User',
    });

    expect(result.accessToken).toBeDefined();
    expect(result.refreshToken).toBeDefined();

    const accessPayload = jwt.verify(result.accessToken, process.env.JWT_ACCESS_SECRET!) as jwt.JwtPayload;
    const refreshPayload = jwt.verify(result.refreshToken, process.env.JWT_REFRESH_SECRET!) as jwt.JwtPayload;

    expect(accessPayload.userId).toBe(result.user.id);
    expect(refreshPayload.userId).toBe(result.user.id);

    // Access token should expire in ~15 minutes (900 seconds)
    expect(accessPayload.exp! - accessPayload.iat!).toBe(900);
    // Refresh token should expire in ~7 days (604800 seconds)
    expect(refreshPayload.exp! - refreshPayload.iat!).toBe(604800);
  });

  test('hashes password before storing -- never stores plain text', async () => {
    const result = await register({
      email: 'user@example.com',
      password: 'password123',
      displayName: 'Test User',
    });

    const storedUser = await testPrisma.user.findUnique({
      where: { email: 'user@example.com' },
    });

    expect(storedUser).not.toBeNull();
    expect(storedUser!.password).not.toBe('password123');
    expect(bcrypt.compareSync('password123', storedUser!.password)).toBe(true);
  });
});

describe('Registration API Endpoint', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('POST /api/auth/register returns 201 and sets auth cookies on success', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'new@example.com',
        password: 'password123',
        displayName: 'New User',
      });

    expect(response.status).toBe(201);
    expect(response.body.user.id).toBeDefined();
    expect(response.body.user.email).toBe('new@example.com');
    expect(response.body.user.displayName).toBe('New User');
    expect(response.body.user.createdAt).toBeDefined();
    expect(response.body.user.password).toBeUndefined();

    const cookies = response.headers['set-cookie'];
    expect(cookies).toBeDefined();
    const cookieStr = Array.isArray(cookies) ? cookies.join('; ') : cookies;
    expect(cookieStr).toContain('accessToken');
    expect(cookieStr).toContain('refreshToken');
    expect(cookieStr).toContain('HttpOnly');
  });

  test('POST /api/auth/register returns 400 for invalid email', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'bad', password: 'password123', displayName: 'User' });

    expect(response.status).toBe(400);
    expect(response.body.error.fields.email).toBeDefined();
  });

  test('POST /api/auth/register returns 400 for short password', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@example.com', password: 'short', displayName: 'User' });

    expect(response.status).toBe(400);
    expect(response.body.error.fields.password).toBeDefined();
  });

  test('POST /api/auth/register returns 400 for empty display name', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@example.com', password: 'password123', displayName: '' });

    expect(response.status).toBe(400);
    expect(response.body.error.fields.displayName).toBeDefined();
  });

  test('POST /api/auth/register returns 409 when email is already taken', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'dupe@example.com', password: 'password123', displayName: 'First' });

    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'dupe@example.com', password: 'password456', displayName: 'Second' });

    expect(response.status).toBe(409);
    expect(response.body.error.message).toMatch(/email.*already/i);
  });

  test('POST /api/auth/register returns 400 when request body is missing', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error.fields).toBeDefined();
  });

  test('POST /api/auth/register trims whitespace from email', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: '  user@example.com  ', password: 'password123', displayName: 'User' });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('user@example.com');
  });

  test('POST /api/auth/register succeeds with exactly 8-character password', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'boundary@example.com', password: '12345678', displayName: 'User' });

    expect(response.status).toBe(201);
  });

  test('register does not return password field in response body', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'nopwd@example.com', password: 'password123', displayName: 'User' });

    expect(response.status).toBe(201);
    expect(response.body.user.password).toBeUndefined();
  });

  test('email uniqueness check is case-insensitive', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'User@Example.com', password: 'password123', displayName: 'First' });

    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@example.com', password: 'password456', displayName: 'Second' });

    expect(response.status).toBe(409);
  });

  test('POST /api/auth/register ignores extra fields in request body', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'extra@example.com', password: 'password123', displayName: 'User', isAdmin: true });

    expect(response.status).toBe(201);
    expect(response.body.user.isAdmin).toBeUndefined();
  });
});

describe('verifyAccessToken', () => {
  test('returns userId for a valid token', () => {
    const token = jwt.sign({ userId: 'user-123', jti: 'test-jti' }, process.env.JWT_ACCESS_SECRET!);
    const result = verifyAccessToken(token);
    expect(result).toEqual({ userId: 'user-123' });
  });

  test('throws AuthenticationError for an expired token', () => {
    const expiredToken = jwt.sign(
      { userId: 'user-123', jti: 'test-jti' },
      process.env.JWT_ACCESS_SECRET!,
      { expiresIn: '0s' }
    );
    expect(() => verifyAccessToken(expiredToken)).toThrow(AuthenticationError);
  });
});

describe('Registration with invite code', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await testPrisma.$disconnect();
  });

  test('register with valid inviteCode creates TeamMember and returns team and defaultChannel', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-reg@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Reg Team', ownerId: owner.id },
    });
    await testPrisma.channel.create({
      data: { teamId: team.id, name: 'general', isDefault: true },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'REGCODE1',
        createdById: owner.id,
      },
    });

    const result = await register({
      email: 'joiner@test.com',
      password: 'Password1!',
      displayName: 'Joiner',
      inviteCode: inviteCode.code,
    });

    expect((result as any).team.id).toBe(team.id);
    expect((result as any).defaultChannel.isDefault).toBe(true);

    const member = await testPrisma.teamMember.findFirst({
      where: { userId: result.user.id, teamId: team.id },
    });
    expect(member).not.toBeNull();
    expect(member!.role).toBe('MEMBER');

    const updatedCode = await testPrisma.inviteCode.findUnique({ where: { id: inviteCode.id } });
    expect(updatedCode!.useCount).toBe(1);
  });

  test('POST /api/auth/register returns 201 with team and defaultChannel when inviteCode is valid', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-route@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Route Team', ownerId: owner.id },
    });
    await testPrisma.channel.create({
      data: { teamId: team.id, name: 'general', isDefault: true },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'ROUTE001',
        createdById: owner.id,
      },
    });

    const response = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'routejoiner@test.com',
        password: 'Password1!',
        displayName: 'Route Joiner',
        inviteCode: inviteCode.code,
      });

    expect(response.status).toBe(201);
    expect(response.body.user.id).toBeDefined();
    expect(response.body.team.id).toBe(team.id);
    expect(response.body.team.name).toBe('Route Team');
    expect(response.body.defaultChannel.name).toBe('general');
    expect(response.body.defaultChannel.id).toBeDefined();
  });

  test('POST /api/auth/register returns 400 and does not create user when inviteCode is invalid', async () => {
    const owner = await testPrisma.user.create({
      data: { email: 'owner-invalid@test.com', password: 'hashed', displayName: 'Owner' },
    });
    const team = await testPrisma.team.create({
      data: { name: 'Invalid Code Team', ownerId: owner.id },
    });
    const inviteCode = await testPrisma.inviteCode.create({
      data: {
        teamId: team.id,
        code: 'REVOKED2',
        createdById: owner.id,
        revokedAt: new Date(),
      },
    });

    const response = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'newuser-invalid@test.com',
        password: 'Password1!',
        displayName: 'New User',
        inviteCode: inviteCode.code,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/invite code is invalid or has expired/i);

    const user = await testPrisma.user.findUnique({ where: { email: 'newuser-invalid@test.com' } });
    expect(user).toBeNull();
  });

  test('POST /api/auth/register without inviteCode returns 201 with only user, no team', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'noteam@test.com',
        password: 'Password1!',
        displayName: 'No Team User',
      });

    expect(response.status).toBe(201);
    expect(response.body.user.id).toBeDefined();
    expect(response.body.team).toBeUndefined();
    expect(response.body.defaultChannel).toBeUndefined();

    const member = await testPrisma.teamMember.findFirst({
      where: { userId: response.body.user.id },
    });
    expect(member).toBeNull();
  });

  test('treats empty string inviteCode as no invite code — registers normally', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'emptycode@test.com',
        password: 'Password1!',
        displayName: 'Empty Code User',
        inviteCode: '',
      });

    expect(response.status).toBe(201);
    expect(response.body.team).toBeUndefined();

    const member = await testPrisma.teamMember.findFirst({
      where: { userId: response.body.user.id },
    });
    expect(member).toBeNull();
  });

  test('register without inviteCode creates user with no team membership', async () => {
    const result = await register({
      email: 'noinvite@test.com',
      password: 'Password1!',
      displayName: 'No Invite',
    });

    expect(result.user.id).toBeDefined();
    expect((result as any).team).toBeUndefined();

    const member = await testPrisma.teamMember.findFirst({
      where: { userId: result.user.id },
    });
    expect(member).toBeNull();
  });
});
