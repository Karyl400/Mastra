import { z } from 'zod';

export const sendInput = z.object({
  recipientEmail: z.string().email().max(120),
  subject: z.string().min(1).max(120),
  body: z.string().min(1).max(2000),
});

export const reminderInput = z.object({
  recipientEmail: z.string().email().max(120).optional(),
  message: z.string().min(1).max(500),
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export type SendInput = z.infer<typeof sendInput>;
export type ReminderInput = z.infer<typeof reminderInput>;
