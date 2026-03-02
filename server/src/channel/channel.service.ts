import prisma from '../prisma.js';
import { ConflictError } from '../lib/errors.js';

export async function createDefaultChannel(teamId: string) {
  return prisma.channel.create({
    data: { name: 'general', teamId, isDefault: true },
  });
}

export async function getTeamChannels(teamId: string, userId: string) {
  // Single query replaces the previous 2N+1 per-channel Prisma calls.
  // The FILTER clause applies a different lastReadAt cutoff per channel row,
  // which is not expressible with Prisma's structured API.
  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      name: string;
      description: string | null;
      teamId: string;
      isDefault: boolean;
      createdById: string | null;
      createdAt: Date;
      unreadCount: bigint;
    }>
  >`
    SELECT
      c.id,
      c.name,
      c.description,
      c."teamId",
      c."isDefault",
      c."createdById",
      c."createdAt",
      COUNT(m.id) FILTER (
        WHERE crs."lastReadAt" IS NULL
           OR m."createdAt" > crs."lastReadAt"
      ) AS "unreadCount"
    FROM "Channel" c
    LEFT JOIN "Message" m
      ON m."channelId" = c.id
    LEFT JOIN "ChannelReadState" crs
      ON crs."channelId" = c.id
     AND crs."userId" = ${userId}
    WHERE c."teamId" = ${teamId}
    GROUP BY c.id, c.name, c.description, c."teamId", c."isDefault", c."createdById", c."createdAt"
    ORDER BY c."createdAt" ASC
  `;

  return rows.map((row) => ({ ...row, unreadCount: Number(row.unreadCount) }));
}

export async function markChannelRead(userId: string, channelId: string): Promise<void> {
  await prisma.channelReadState.upsert({
    where: { userId_channelId: { userId, channelId } },
    create: { userId, channelId, lastReadAt: new Date() },
    update: { lastReadAt: new Date() },
  });
}

export async function createChannel({
  teamId,
  name,
  description,
  createdById,
}: {
  teamId: string;
  name: string;
  description?: string;
  createdById: string;
}) {
  const existing = await prisma.channel.findFirst({ where: { teamId, name } });
  if (existing) {
    throw new ConflictError('A channel with that name already exists');
  }
  return prisma.channel.create({
    data: { teamId, name, description, isDefault: false, createdById },
  });
}
