import type { ObservabilityFacts } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading } from '../value-objects/signal';
import { judge } from './signal-stats';
import { within } from './signal-readings-service';

const HOUR = 3_600_000;

type Def = (id: string) => SignalDefinition;

function hoursSince(at: number | null, now: number): number | null {
  return at === null ? null : Math.round(((now - at) / HOUR) * 10) / 10;
}

function latest<T extends { at: number }>(items: readonly T[]): T | null {
  return items.reduce<T | null>(
    (best, item) => (best === null || item.at > best.at ? item : best),
    null,
  );
}

export function opsReadings(
  facts: ObservabilityFacts,
  context: { now: number; deploymentCommit: string | null },
  def: Def,
): SignalReading[] {
  const { now } = context;
  const lastHealth = latest(facts.health);
  const cronAt = latest([...facts.health, ...facts.dispatch])?.at ?? null;
  const down = lastHealth ? lastHealth.links.filter((l) => !l.ok).length : null;
  const dedup = facts.dedup.filter((d) => within(d.at, now, 7));
  const count = (o: string) => dedup.filter((d) => d.outcome === o).length;
  const reclaimed = count('reclaimed_local') + count('reclaimed_shared');
  const lastDispatch = latest(facts.dispatch);
  const eventAge = hoursSince(facts.lastSlackEventAt, now);
  const cronAge = hoursSince(cronAt, now);
  return [
    {
      id: 'last_slack_event',
      state: judge(eventAge, 1, def('last_slack_event')),
      value: eventAge,
      n: eventAge === null ? 0 : 1,
    },
    {
      id: 'last_cron',
      state: judge(cronAge, 1, def('last_cron')),
      value: cronAge,
      n: cronAge === null ? 0 : 1,
    },
    {
      id: 'deployment_commit',
      state: context.deploymentCommit ? 'ok' : 'not_measured',
      value: context.deploymentCommit ? context.deploymentCommit.slice(0, 7) : null,
      n: context.deploymentCommit ? 1 : 0,
    },
    {
      id: 'model_health',
      state: judge(down, lastHealth ? 1 : 0, def('model_health')),
      value: down,
      n: lastHealth ? lastHealth.links.length : 0,
      detail: Object.fromEntries(
        (lastHealth?.links ?? []).map((l) => [
          l.id,
          l.ok ? `ok ${l.ms} ms` : `KO ${l.error ?? ''}`.trim(),
        ]),
      ),
    },
    {
      id: 'slack_retries_vs_duplicates',
      state: 'ok',
      value: dedup.length,
      n: dedup.length,
      detail: {
        retriesSeen: dedup.filter((d) => d.retryNum !== null).length,
        duplicateLocal: count('duplicate_local'),
        duplicateShared: count('duplicate_shared'),
      },
    },
    {
      id: 'reclaimed_claims',
      state: judge(reclaimed, 1, def('reclaimed_claims')),
      value: reclaimed,
      n: dedup.length,
    },
    {
      id: 'reminders',
      state:
        facts.strandedReminders === null
          ? 'not_measured'
          : judge(facts.strandedReminders, 1, def('reminders')),
      value: facts.strandedReminders,
      n: lastDispatch ? 1 : 0,
      detail: lastDispatch
        ? {
            due: lastDispatch.due,
            sent: lastDispatch.sent,
            failed: lastDispatch.failed,
            stale: lastDispatch.stale,
          }
        : undefined,
    },
    {
      id: 'residual_risk',
      state: 'warn',
      value:
        'generateDocument, sendNotification, scheduleReminder, updateOnboardingStatus, scheduleCandidateInterview',
      n: 5,
    },
  ];
}
