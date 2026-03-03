import { z } from 'zod';

export const createTeamSchema = z.object({
  name: z.string().trim().min(1),
});

export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export const createInviteCodeSchema = z.object({
  maxUses: z.number().int().min(1).nullable(),
  expiresAt: z.string().datetime().nullable(),
});

export type CreateInviteCodeInput = z.infer<typeof createInviteCodeSchema>;

export const joinTeamSchema = z.object({
  code: z.string().min(1),
});

export type JoinTeamInput = z.infer<typeof joinTeamSchema>;
