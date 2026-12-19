import { z } from 'zod';

export const scheduleInterviewInput = z.object({
  candidateEmail: z.string().email().describe('Adresse du candidat.'),
  candidateName: z
    .string()
    .min(1)
    .max(80)
    .optional()
    .describe(
      'Nom du candidat, UNIQUEMENT s’il a été donné. Ne le déduis jamais de l’adresse email.',
    ),
  startsAt: z
    .string()
    .describe(
      'Date et heure LOCALES de l’entretien, ex. 2026-09-15T14:00 (09-15T14:00 si l’année n’a pas été dite). Sans fuseau. Ne demande JAMAIS l’année ni le fuseau. Transcris ce qui a été dit, n’invente ni jour ni heure.',
    ),
  position: z.string().max(80).optional().describe('Poste concerné, si précisé.'),
  location: z.string().max(200).optional().describe('Lieu physique ou lien de visio, si précisé.'),
  reminder: z
    .boolean()
    .optional()
    .describe(
      'false UNIQUEMENT si le demandeur dit explicitement « sans rappel ». Sinon omets-le.',
    ),
});

export type InterviewInput = z.infer<typeof scheduleInterviewInput>;
