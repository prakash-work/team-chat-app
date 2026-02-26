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

export async function getChannelMessages({
  channelId,
  limit,
  before,
}: {
  channelId: string;
  limit: number;
  before?: string;
}): Promise<{ messages: MessageWithAuthor[]; hasMore: boolean; nextCursor: string | null }> {
  // Fetch one extra to detect whether more messages exist beyond this page
  const rows = await prisma.message.findMany({
    where: { channelId },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    cursor: before ? { id: before } : undefined,
    skip: before ? 1 : 0,
    include: { author: { select: { id: true, displayName: true } } },
  });

  // If we got more than limit, there are older messages
  const hasMore = rows.length > limit;
  if (hasMore) rows.pop();

  // Results came back newest-first; reverse to oldest-first for display
  const messages = rows.reverse() as MessageWithAuthor[];

  // The cursor for the next (older) page is only meaningful when there are more messages to load
  const nextCursor = hasMore && messages.length > 0 ? messages[0].id : null;

  return { messages, hasMore, nextCursor };
}
