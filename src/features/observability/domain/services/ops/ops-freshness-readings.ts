import type { ObservabilityFacts } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import type { Def, ReadingContext } from '../kit/reading-kit';
import { judge } from '../kit/signal-stats';

const HOUR = 3_600_000;

function hoursSince(at: number | null, now: number): number | null {
  return at === null ? null : Math.round(((now - at) / HOUR) * 10) / 10;
}

export function latest<T extends { at: number }>(items: readonly T[]): T | null {
  return items.reduce<T | null>(
    (best, item) => (best === null || item.at > best.at ? item : best),
    null,
  );
}

function ageReading(id: string, age: number | null, def: Def): SignalReading {
  return { id, state: judge(age, 1, def(id)), value: age, n: age === null ? 0 : 1 };
}

export function freshnessReadings(
  facts: ObservabilityFacts,
  ctx: ReadingContext,
  def: Def,
): SignalReading[] {
  const cronAt = latest([...facts.health, ...facts.dispatch])?.at ?? null;
  const commit = ctx.deploymentCommit;
  return [
    ageReading('last_slack_event', hoursSince(facts.lastSlackEventAt, ctx.now), def),
    ageReading('last_cron', hoursSince(cronAt, ctx.now), def),
    {
      id: 'deployment_commit',
      state: commit ? 'ok' : 'not_measured',
      value: commit ? commit.slice(0, 7) : null,
      n: commit ? 1 : 0,
    },
  ];
}

export function modelHealthReading(facts: ObservabilityFacts, def: Def): SignalReading {
  const lastHealth = latest(facts.health);
  const down = lastHealth ? lastHealth.links.filter((l) => !l.ok).length : null;
  const links = lastHealth?.links ?? [];
  return {
    id: 'model_health',
    state: judge(down, lastHealth ? 1 : 0, def('model_health')),
    value: down,
    n: lastHealth ? lastHealth.links.length : 0,
    detail: Object.fromEntries(
      links.map((l) => [l.id, l.ok ? `ok ${l.ms} ms` : `KO ${l.error ?? ''}`.trim()]),
    ),
  };
}
