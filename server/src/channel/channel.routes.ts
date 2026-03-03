import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import { handleError } from '../lib/http-errors.js';
import { AuthorizationError, NotFoundError } from '../lib/errors.js';
import { getTeamChannels, createChannel, markChannelRead } from './channel.service.js';
import { createChannelSchema } from './channel.validation.js';
import { getIo } from '../lib/socket-instance.js';
import prisma from '../prisma.js';

const channelRouter = Router({ mergeParams: true });

channelRouter.get('/', requireAuth, async (req, res) => {
  try {
    const { teamId } = req.params;
    const member = await prisma.teamMember.findFirst({
      where: { userId: req.user!.userId, teamId },
    });
    if (!member) {
      throw new AuthorizationError('You are not a member of this team');
    }
    const channels = await getTeamChannels(teamId, req.user!.userId);
    res.json({ channels });
  } catch (error) {
    handleError(error, res);
  }
});

export const channelReadRouter = Router();

channelReadRouter.post('/:channelId/read', requireAuth, async (req, res) => {
  try {
    const { channelId } = req.params;
    const channel = await prisma.channel.findUnique({ where: { id: channelId } });
    if (!channel) {
      throw new NotFoundError('Channel not found');
    }
    const member = await prisma.teamMember.findFirst({
      where: { userId: req.user!.userId, teamId: channel.teamId },
    });
    if (!member) {
      throw new AuthorizationError('You are not a member of this team');
    }
    await markChannelRead(req.user!.userId, channelId);
    res.status(204).end();
  } catch (error) {
    handleError(error, res);
  }
});

channelRouter.post('/', requireAuth, async (req, res) => {
  try {
    const { teamId } = req.params;
    const member = await prisma.teamMember.findFirst({
      where: { userId: req.user!.userId, teamId },
    });
    if (!member) {
      throw new AuthorizationError('You are not a member of this team');
    }
    const { name, description } = createChannelSchema.parse(req.body);
    const channel = await createChannel({ teamId, name, description, createdById: req.user!.userId });
    getIo()?.to(`team:${teamId}`).emit('channel:created', {
      id: channel.id,
      name: channel.name,
      description: channel.description,
      createdAt: channel.createdAt,
      createdById: channel.createdById,
    });
    res.status(201).json({ channel });
  } catch (error) {
    handleError(error, res);
  }
});

export default channelRouter;
