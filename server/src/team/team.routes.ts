import { Router, type Request, type Response } from 'express';
import { createTeamSchema, createInviteCodeSchema, joinTeamSchema } from './team.validation.js';
import { createTeam, getUserTeam, generateInviteCode, listInviteCodes, revokeInviteCode, joinTeamWithCode } from './team.service.js';
import { requireAuth } from '../auth/auth.middleware.js';
import { handleError } from '../lib/http-errors.js';
import prisma from '../prisma.js';
import { AuthorizationError } from '../lib/errors.js';

const teamRouter = Router();

async function assertTeamOwner(userId: string, teamId: string): Promise<void> {
  const member = await prisma.teamMember.findFirst({ where: { userId, teamId } });
  if (!member) {
    throw new AuthorizationError('You are not a member of this team');
  }
  if (member.role !== 'OWNER') {
    throw new AuthorizationError('Only team owners can manage invite codes');
  }
}

teamRouter.post('/join', requireAuth, async (req: Request, res: Response) => {
  try {
    const input = joinTeamSchema.parse(req.body);
    const result = await joinTeamWithCode(req.user!.userId, input.code);
    res.status(200).json({ team: result.team, defaultChannel: result.defaultChannel });
  } catch (error) {
    handleError(error, res);
  }
});

teamRouter.post('/:teamId/invite-codes', requireAuth, async (req: Request, res: Response) => {
  try {
    const { teamId } = req.params;
    await assertTeamOwner(req.user!.userId, teamId);
    const input = createInviteCodeSchema.parse(req.body);
    const inviteCode = await generateInviteCode({
      teamId,
      createdById: req.user!.userId,
      maxUses: input.maxUses,
      expiresAt: input.expiresAt,
    });
    res.status(201).json({ inviteCode });
  } catch (error) {
    handleError(error, res);
  }
});

teamRouter.get('/:teamId/invite-codes', requireAuth, async (req: Request, res: Response) => {
  try {
    const { teamId } = req.params;
    await assertTeamOwner(req.user!.userId, teamId);
    const inviteCodes = await listInviteCodes(teamId);
    res.status(200).json({ inviteCodes });
  } catch (error) {
    handleError(error, res);
  }
});

teamRouter.delete('/:teamId/invite-codes/:inviteCodeId', requireAuth, async (req: Request, res: Response) => {
  try {
    const { teamId, inviteCodeId } = req.params;
    await assertTeamOwner(req.user!.userId, teamId);
    const inviteCode = await revokeInviteCode({ teamId, inviteCodeId });
    res.status(200).json({ inviteCode });
  } catch (error) {
    handleError(error, res);
  }
});

teamRouter.post('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const input = createTeamSchema.parse(req.body);
    const result = await createTeam({ userId: req.user!.userId, name: input.name });
    res.status(201).json({ team: result.team, defaultChannel: result.defaultChannel });
  } catch (error) {
    handleError(error, res);
  }
});

teamRouter.get('/me', requireAuth, async (req: Request, res: Response) => {
  try {
    const team = await getUserTeam(req.user!.userId);
    res.status(200).json({ team });
  } catch (error) {
    handleError(error, res);
  }
});

export default teamRouter;
