import type { MissionOutcome } from '../../domain/entities/mission';

export function finishColumns(outcome: MissionOutcome, now: Date) {
  return {
    status: outcome.status,
    result: outcome.status === 'succeeded' ? outcome.result : null,
    error: outcome.status === 'failed' ? outcome.error : null,
    finishedAt: now,
  };
}
