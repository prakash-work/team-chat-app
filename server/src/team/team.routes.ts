import { Router, type Request, type Response } from 'express';
import { createTeamSchema } from './team.validation.js';
import { createTeam, getUserTeam } from './team.service.js';
import { requireAuth } from '../auth/auth.middleware.js';
import { handleError } from '../lib/http-errors.js';

const teamRouter = Router();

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
