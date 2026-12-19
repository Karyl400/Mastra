import { defineInternalWrite } from '../../../../shared/agent-runtime';
import { z } from 'zod';

import { makeRunGuard } from '../../../../shared/idempotency/guard';
import { runReschedule, type RescheduleFlowDeps } from '../services/reschedule/reschedule-flow';

export type RescheduleCandidateInterviewDeps = RescheduleFlowDeps;

const rescheduleInterviewInput = z.object({
  candidateEmail: z.string().email().describe('Adresse du candidat dont l’entretien est déplacé.'),
  startsAt: z
    .string()
    .describe(
      'Nouvelle date et heure LOCALES, ex. 2026-09-17T15:00 (09-17T15:00 si l’année n’a pas été dite). Sans fuseau. Ne demande JAMAIS l’année ni le fuseau. Transcris ce qui a été dit, n’invente ni jour ni heure.',
    ),
});

export function makeRescheduleCandidateInterview(deps: RescheduleCandidateInterviewDeps) {
  const runGuard = makeRunGuard();

  return defineInternalWrite({
    id: 'rescheduleCandidateInterview',
    description:
      "Prépare l'email de déplacement d'un entretien déjà envoyé à un candidat, vers une nouvelle date, et l'affiche pour confirmation. N'envoie rien lui-même.",
    inputSchema: rescheduleInterviewInput,
    execute: (data, ctx) => runReschedule(deps, runGuard, data, ctx.request),
  });
}
