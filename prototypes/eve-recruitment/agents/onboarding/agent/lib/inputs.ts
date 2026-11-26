import { z } from 'zod';

export const statusInput = z.object({
  email: z.string().email().max(120).optional(),
  status: z.enum(['in_progress', 'completed']),
});

export const documentInput = z.object({
  email: z.string().email().max(120).optional(),
  type: z.enum(['guide', 'welcome_letter', 'certificate']),
  title: z.string().min(1).max(100),
  content: z.string().min(1).max(4000),
});

export const inviteInput = z.object({
  channel: z.string().min(1).max(80),
  email: z.string().email().max(120),
});

export type StatusInput = z.infer<typeof statusInput>;
export type DocumentInput = z.infer<typeof documentInput>;
export type InviteInput = z.infer<typeof inviteInput>;
