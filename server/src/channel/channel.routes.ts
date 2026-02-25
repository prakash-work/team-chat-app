import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import { handleError } from '../lib/http-errors.js';
import { AuthorizationError } from '../lib/errors.js';
import { getTeamChannels } from './channel.service.js';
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
    const channels = await getTeamChannels(teamId);
    res.json({ channels });
  } catch (error) {
    handleError(error, res);
  }
});

export default channelRouter;
