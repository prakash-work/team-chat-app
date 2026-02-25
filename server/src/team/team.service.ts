import prisma from '../prisma.js';
import { createDefaultChannel } from '../channel/channel.service.js';
import { ConflictError } from '../lib/errors.js';

export { ConflictError };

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
