import { z } from 'zod';

export const createChannelSchema = z.object({
  name: z
    .string()
    .transform((val) => val.trim().toLowerCase().replace(/ /g, '-'))
    .pipe(z.string().min(1, 'Channel name is required').max(80, 'Channel name must be 80 characters or fewer')),
  description: z.string().optional(),
});

export type CreateChannelInput = z.infer<typeof createChannelSchema>;
