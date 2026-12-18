import { defineInternalWrite } from '../../../../shared/agent-runtime';
import { z } from 'zod';

import { makeRunGuard } from '../../../../shared/idempotency/guard';
import { runCancellation, type CancellationFlowDeps } from '../services/cancel-interview-flow';

export type CancelCandidateInterviewDeps = CancellationFlowDeps;

const cancelInterviewInput = z.object({
  candidateEmail: z.string().email().describe('Adresse du candidat dont l’entretien est annulé.'),
});

export function makeCancelCandidateInterview(deps: CancelCandidateInterviewDeps) {
  const runGuard = makeRunGuard();

  return defineInternalWrite({
    id: 'cancelCandidateInterview',
    description:
      "Prépare l'email d'annulation d'un entretien déjà envoyé à un candidat, et l'affiche pour confirmation. N'envoie rien lui-même.",
    inputSchema: cancelInterviewInput,
    execute: (data, ctx) => runCancellation(deps, runGuard, data, ctx.request),
  });
}
