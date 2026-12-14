import { z } from 'zod';
import { TOOL_REASONS } from '../tool-reasons';

export const reasonSchema = z.enum(TOOL_REASONS);

export const refusalOutputSchema = z
  .object({
    status: z.string().optional(),
    reason: reasonSchema.optional(),
    hint: z.string().optional(),
  })
  .passthrough();
