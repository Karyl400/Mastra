import { join, resolve } from 'node:path';

import { referenceTree } from '../reference-tree';
import { generatedFacts } from './generated-facts';

interface Side {
  readonly build: (facts: unknown, context: unknown) => unknown;
  readonly catalogue: unknown;
  readonly parse: (
    query: Record<string, string>,
    agents: readonly string[],
  ) => {
    ok: boolean;
    filters?: unknown;
  };
}

const SERVICES = 'src/features/observability/domain/services';
const MODULES = ['observability-snapshot.ts', 'signal-catalogue.ts', 'fact-filters.ts'];
const AGENTS = [
  'onboardingOrchestrator',
  'notificationAgent',
  'knowledgeAgent',
  'recruitmentAgent',
];
const NOW = Date.UTC(2026, 10, 12, 12);
const QUERIES: Record<string, string>[] = [
  ...['24h', '7d', '14d'].flatMap((window) =>
    ['all', 'knowledgeAgent', 'recruitmentAgent'].flatMap((agent) =>
      ['all', 'groq', 'gemini', 'mistral', 'unknown'].flatMap((link) =>
        ['all', 'dm', 'channel'].map((surface) => ({ window, agent, link, surface })),
      ),
    ),
  ),
  { window: 'x' },
  { agent: 'inconnu' },
  { link: 'x' },
  { surface: 'x' },
];

async function load(root: string): Promise<Side> {
  const [snapshot, catalogue, filters] = await Promise.all(
    MODULES.map((file) => import(join(root, SERVICES, file))),
  );
  return {
    build: snapshot.buildObservabilitySnapshot,
    catalogue: catalogue.SIGNAL_CATALOGUE,
    parse: filters.parseFilters,
  };
}

function serialize(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => (typeof v === 'function' ? String(v) : v));
}

function differences(before: Side, after: Side, seed: number): string[] {
  const facts = generatedFacts(seed, NOW);
  return QUERIES.flatMap((query) => {
    const [a, b] = [before.parse(query, AGENTS), after.parse(query, AGENTS)];
    if (serialize(a) !== serialize(b)) {
      return [`parseFilters ${serialize(query)}`];
    }
    const context = { now: NOW, deploymentCommit: seed % 2 ? 'abc1234' : null, filters: a.filters };
    const same =
      !a.ok || serialize(before.build(facts, context)) === serialize(after.build(facts, context));
    return same ? [] : [`graine ${seed} ${serialize(query)}`];
  });
}

const ref = process.argv[2] ?? 'HEAD';
const [before, after] = await Promise.all([load(referenceTree(ref, ['src'])), load(resolve('.'))]);
const seeds = Array.from({ length: 24 }, (_, i) => i + 1);
const found = [
  ...(serialize(before.catalogue) === serialize(after.catalogue) ? [] : ['SIGNAL_CATALOGUE']),
  ...seeds.flatMap((seed) => differences(before, after, seed)),
];
console.log(
  `référence ${ref} · ${seeds.length} jeux de faits × ${QUERIES.length} requêtes · écarts : ${found.length}`,
);
found.slice(0, 5).forEach((line) => console.log(`  ${line}`));
process.exit(found.length === 0 ? 0 : 1);
