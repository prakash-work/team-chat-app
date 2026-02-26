import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import { handleError } from '../lib/http-errors.js';
import { AuthorizationError } from '../lib/errors.js';
import prisma from '../prisma.js';
import { getChannelMessages } from './message.service.js';

const messageRouter = Router({ mergeParams: true });

messageRouter.get('/', requireAuth, async (req, res) => {
  try {
    const { channelId } = req.params;
    const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 50, 0), 100);
    const before = req.query.before as string | undefined;

    const channel = await prisma.channel.findUnique({ where: { id: channelId } });
    if (!channel) {
      throw new AuthorizationError('Channel not found');
    }

    const membership = await prisma.teamMember.findFirst({
      where: { userId: req.user!.userId, teamId: channel.teamId },
    });
    if (!membership) {
      throw new AuthorizationError('Not a member of this channel\'s team');
    }

    const { messages, hasMore, nextCursor } = await getChannelMessages({ channelId, limit, before });

    res.json({ messages, hasMore, nextCursor });
  } catch (error) {
    handleError(error, res);
  }
});

export default messageRouter;
