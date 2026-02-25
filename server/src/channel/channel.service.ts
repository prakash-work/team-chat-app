import prisma from '../prisma.js';

export async function createDefaultChannel(teamId: string) {
  return prisma.channel.create({
    data: { name: 'general', teamId, isDefault: true },
  });
}

export async function getTeamChannels(teamId: string) {
  return prisma.channel.findMany({
    where: { teamId },
    orderBy: { createdAt: 'asc' },
  });
}
