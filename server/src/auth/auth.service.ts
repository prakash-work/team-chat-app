import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import prisma from '../prisma.js';
import type { RegisterInput, LoginInput } from './auth.validation.js';
import { ConflictError, AuthenticationError } from '../lib/errors.js';
import { preValidateInviteCode, validateAndConsumeInviteCode } from '../team/team.service.js';

export { ConflictError, AuthenticationError };

export function generateTokens(userId: string) {
  const accessToken = jwt.sign(
    { userId, jti: randomUUID() },
    process.env.JWT_ACCESS_SECRET!,
    { expiresIn: '15m' }
  );

  const refreshToken = jwt.sign(
    { userId, jti: randomUUID() },
    process.env.JWT_REFRESH_SECRET!,
    { expiresIn: '7d' }
  );

  return { accessToken, refreshToken };
}

export async function storeRefreshToken(token: string, userId: string, expiresAt: Date) {
  await prisma.refreshToken.create({
    data: { token, userId, expiresAt },
  });
}

function excludePassword<T extends { password: string }>(user: T): Omit<T, 'password'> {
  const { password: _, ...rest } = user;
  return rest as Omit<T, 'password'>;
}

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    throw new AuthenticationError('Invalid credentials');
  }

  const passwordMatch = await bcrypt.compare(input.password, user.password);
  if (!passwordMatch) {
    throw new AuthenticationError('Invalid credentials');
  }

  const { accessToken, refreshToken } = generateTokens(user.id);

  const refreshPayload = jwt.decode(refreshToken) as jwt.JwtPayload;
  const expiresAt = new Date(refreshPayload.exp! * 1000);
  await storeRefreshToken(refreshToken, user.id, expiresAt);

  return { user: excludePassword(user), accessToken, refreshToken };
}

export async function refreshSession(refreshTokenString: string) {
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(refreshTokenString, process.env.JWT_REFRESH_SECRET!) as jwt.JwtPayload;
  } catch {
    throw new AuthenticationError('Invalid credentials');
  }

  const stored = await prisma.refreshToken.findUnique({ where: { token: refreshTokenString } });
  if (!stored || stored.revokedAt) {
    throw new AuthenticationError('Invalid credentials');
  }
  if (stored.expiresAt < new Date()) {
    throw new AuthenticationError('Invalid credentials');
  }

  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const { accessToken, refreshToken } = generateTokens(payload.userId);
  const refreshPayload = jwt.decode(refreshToken) as jwt.JwtPayload;
  const expiresAt = new Date(refreshPayload.exp! * 1000);
  await storeRefreshToken(refreshToken, payload.userId, expiresAt);

  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user) {
    throw new AuthenticationError('Invalid credentials');
  }

  return { user: excludePassword(user), accessToken, refreshToken };
}

export async function register(input: RegisterInput) {
  const trimmedCode = input.inviteCode?.trim();

  if (trimmedCode) {
    await preValidateInviteCode(trimmedCode);
  }

  const hashedPassword = await bcrypt.hash(input.password, 10);

  try {
    const user = await prisma.user.create({
      data: {
        email: input.email,
        password: hashedPassword,
        displayName: input.displayName,
      },
    });

    const tokens = generateTokens(user.id);
    const refreshPayload = jwt.decode(tokens.refreshToken) as jwt.JwtPayload;
    const expiresAt = new Date(refreshPayload.exp! * 1000);
    await storeRefreshToken(tokens.refreshToken, user.id, expiresAt);

    let team: Awaited<ReturnType<typeof validateAndConsumeInviteCode>>['team'] | undefined;
    let defaultChannel: Awaited<ReturnType<typeof validateAndConsumeInviteCode>>['defaultChannel'] | undefined;

    if (trimmedCode) {
      const teamResult = await validateAndConsumeInviteCode(trimmedCode, user.id);
      team = teamResult.team;
      defaultChannel = teamResult.defaultChannel ?? undefined;
    }

    return {
      user: excludePassword(user),
      ...tokens,
      ...(team ? { team } : {}),
      ...(defaultChannel ? { defaultChannel } : {}),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictError('A user with this email already exists');
    }
    throw error;
  }
}
