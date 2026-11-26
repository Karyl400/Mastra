import { z } from 'zod';

const ONE_LINE = /^[^\u0000-\u001f\u007f]*$/;

export const interviewInput = z.object({
  candidateEmail: z.string().email().describe('Adresse du candidat.'),
  candidateName: z
    .string()
    .min(1)
    .max(80)
    .regex(ONE_LINE)
    .optional()
    .describe(
      'Nom du candidat, UNIQUEMENT s’il a été donné. Ne le déduis jamais de l’adresse email.',
    ),
  startsAt: z
    .string()
    .describe(
      'Date et heure de l’entretien en ISO 8601, ex. 2026-08-20T14:00:00+01:00. Transcris ce qui a été dit, n’invente ni jour ni heure.',
    ),
  position: z.string().max(80).regex(ONE_LINE).optional().describe('Poste concerné, si précisé.'),
  location: z
    .string()
    .max(200)
    .regex(ONE_LINE)
    .optional()
    .describe('Lieu physique ou lien de visio, si précisé.'),
});

export type InterviewInput = z.infer<typeof interviewInput>;
