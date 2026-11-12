import type { DedupFact, ObservabilityFacts } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { within, type Def, type Readings } from '../kit/reading-kit';
import { judge } from '../kit/signal-stats';
import { freshnessReadings, latest, modelHealthReading } from './ops-freshness-readings';

const RESIDUAL_RISK: SignalReading = {
  id: 'residual_risk',
  state: 'warn',
  value:
    'generateDocument, sendNotification, scheduleReminder, updateOnboardingStatus, scheduleCandidateInterview',
  n: 5,
};

function outcomeCount(dedup: readonly DedupFact[], outcome: DedupFact['outcome']): number {
  return dedup.filter((d) => d.outcome === outcome).length;
}

function retriesReading(dedup: readonly DedupFact[]): SignalReading {
  return {
    id: 'slack_retries_vs_duplicates',
    state: 'ok',
    value: dedup.length,
    n: dedup.length,
    detail: {
      retriesSeen: dedup.filter((d) => d.retryNum !== null).length,
      duplicateLocal: outcomeCount(dedup, 'duplicate_local'),
      duplicateShared: outcomeCount(dedup, 'duplicate_shared'),
    },
  };
}

function dedupReadings(facts: ObservabilityFacts, now: number, def: Def): SignalReading[] {
  const dedup = facts.dedup.filter((d) => within(d.at, now, 7));
  const reclaimed =
    outcomeCount(dedup, 'reclaimed_local') + outcomeCount(dedup, 'reclaimed_shared');
  const state = judge(reclaimed, 1, def('reclaimed_claims'));
  return [
    retriesReading(dedup),
    { id: 'reclaimed_claims', state, value: reclaimed, n: dedup.length },
  ];
}

function remindersReading(facts: ObservabilityFacts, def: Def): SignalReading {
  const last = latest(facts.dispatch);
  const stranded = facts.strandedReminders;
  return {
    id: 'reminders',
    state: stranded === null ? 'not_measured' : judge(stranded, 1, def('reminders')),
    value: stranded,
    n: last ? 1 : 0,
    detail: last
      ? { due: last.due, sent: last.sent, failed: last.failed, stale: last.stale }
      : undefined,
  };
}

export const opsReadings: Readings = (facts, ctx, def) => [
  ...freshnessReadings(facts, ctx, def),
  modelHealthReading(facts, def),
  ...dedupReadings(facts, ctx.now, def),
  remindersReading(facts, def),
  { ...RESIDUAL_RISK },
];
