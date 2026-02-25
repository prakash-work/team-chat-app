import prisma from '../prisma.js';

export interface MessageWithAuthor {
  id: string;
  channelId: string;
  content: string;
  createdAt: Date;
  author: { id: string; displayName: string };
}

export async function createMessage({
  channelId,
  authorId,
  content,
}: {
  channelId: string;
  authorId: string;
  content: string;
}): Promise<MessageWithAuthor> {
  return prisma.message.create({
    data: { channelId, authorId, content },
    include: { author: { select: { id: true, displayName: true } } },
  });
}
