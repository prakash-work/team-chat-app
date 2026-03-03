import { randomBytes } from 'crypto';
import prisma from '../prisma.js';
import { createDefaultChannel } from '../channel/channel.service.js';
import { ConflictError, BadRequestError, NotFoundError } from '../lib/errors.js';

export { ConflictError };

const INVITE_CODE_CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const INVITE_CODE_LENGTH = 8;

function generateCode(): string {
  const bytes = randomBytes(INVITE_CODE_LENGTH);
  return Array.from(bytes)
    .map((byte) => INVITE_CODE_CHARSET[byte % INVITE_CODE_CHARSET.length])
    .join('');
}

export async function generateInviteCode({
  teamId,
  createdById,
  maxUses,
  expiresAt,
}: {
  teamId: string;
  createdById: string;
  maxUses: number | null;
  expiresAt: string | null;
}) {
  let code: string;
  let attempts = 0;
  do {
    code = generateCode();
    const existing = await prisma.inviteCode.findUnique({ where: { code } });
    if (!existing) break;
    attempts++;
    if (attempts >= 5) {
      throw new Error('Failed to generate a unique invite code');
    }
  } while (true);

  return prisma.inviteCode.create({
    data: {
      teamId,
      createdById,
      code,
      maxUses,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
    },
  });
}

export async function listInviteCodes(teamId: string) {
  return prisma.inviteCode.findMany({
    where: { teamId, revokedAt: null },
    orderBy: { createdAt: 'desc' },
  });
}

export async function revokeInviteCode({ teamId, inviteCodeId }: { teamId: string; inviteCodeId: string }) {
  const code = await prisma.inviteCode.findFirst({ where: { id: inviteCodeId, teamId } });
  if (!code) {
    throw new NotFoundError('Invite code not found');
  }
  if (code.revokedAt !== null) {
    throw new BadRequestError('Code has already been revoked');
  }
  const updated = await prisma.inviteCode.update({
    where: { id: inviteCodeId },
    data: { revokedAt: new Date() },
  });
  return { id: updated.id, revokedAt: updated.revokedAt };
}

function assertCodeIsUsable(record: {
  revokedAt: Date | null;
  expiresAt: Date | null;
  maxUses: number | null;
  useCount: number;
}): void {
  if (record.revokedAt !== null) {
    throw new BadRequestError('Invite code is invalid or has expired');
  }
  if (record.expiresAt !== null && record.expiresAt <= new Date()) {
    throw new BadRequestError('Invite code is invalid or has expired');
  }
  if (record.maxUses !== null && record.useCount >= record.maxUses) {
    throw new BadRequestError('Invite code is invalid or has expired');
  }
}

export async function preValidateInviteCode(code: string): Promise<void> {
  const record = await prisma.inviteCode.findUnique({ where: { code } });
  if (!record) {
    throw new BadRequestError('Invite code is invalid or has expired');
  }
  assertCodeIsUsable(record);
}

export async function validateAndConsumeInviteCode(code: string, userId: string) {
  const record = await prisma.inviteCode.findUnique({ where: { code } });
  if (!record) {
    throw new BadRequestError('Invite code is invalid or has expired');
  }
  assertCodeIsUsable(record);

  const team = await prisma.team.findUnique({ where: { id: record.teamId } });

  await prisma.$transaction(async (tx) => {
    await tx.teamMember.create({ data: { userId, teamId: record.teamId, role: 'MEMBER' } });
    await tx.inviteCode.update({
      where: { id: record.id },
      data: { useCount: { increment: 1 } },
    });
  });

  const defaultChannel = await prisma.channel.findFirst({
    where: { teamId: record.teamId, isDefault: true },
  });

  return { team: team!, defaultChannel };
}

export async function joinTeamWithCode(userId: string, code: string) {
  const existing = await prisma.teamMember.findFirst({ where: { userId } });
  if (existing) {
    throw new ConflictError('You are already a member of this team');
  }
  return validateAndConsumeInviteCode(code, userId);
}

export async function createTeam({ userId, name }: { userId: string; name: string }) {
  const existing = await prisma.teamMember.findFirst({ where: { userId } });
  if (existing) {
    throw new ConflictError('User already belongs to a team');
  }

  const team = await prisma.team.create({
    data: { name, ownerId: userId },
  });

  await prisma.teamMember.create({
    data: { userId, teamId: team.id, role: 'OWNER' },
  });

  const defaultChannel = await createDefaultChannel(team.id);

  return { team, defaultChannel };
}

export async function getUserTeam(userId: string) {
  const member = await prisma.teamMember.findFirst({
    where: { userId },
    include: { team: true },
  });

  return member ? member.team : null;
}
