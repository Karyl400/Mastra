import { readFileSync, writeFileSync, existsSync } from 'node:fs';

import { embedAll, embedOne, PROVIDER, stats } from './embed';
import { DEV } from './dev';
import { EXEMPLARS, type AgentId } from './exemplars';
import { HOLDOUT } from './holdout';
import { MUST, type Case } from './must';
import { embeddingOnly, hybrid, keywordOnly, scoresFor, type Tuning, type Vectors } from './router';

const env = readFileSync(new URL('../../../../.env', import.meta.url), 'utf8');
const apiKey = (env.match(/^GOOGLE_GEMINI_API_KEY=(.*)$/m)?.[1] ?? '').replace(/["']/g, '');
const FROZEN = new URL(
  PROVIDER === 'gemini' ? './frozen.json' : `./frozen.${PROVIDER}.json`,
  import.meta.url,
);
const stage = process.argv[2] ?? 'dev';

const pct = (n: number, d: number) => `${((100 * n) / d).toFixed(1)}% (${n}/${d})`;

async function vectorsFor(cases: readonly Case[]) {
  const exemplarTexts = Object.values(EXEMPLARS).flat();
  const map = await embedAll([...exemplarTexts, ...cases.map((c) => c[0])], apiKey);
  const vectors = Object.fromEntries(
    Object.entries(EXEMPLARS).map(([agent, texts]) => [agent, texts.map((t) => map.get(t)!)]),
  ) as Vectors;
  return { map, vectors };
}

function score(cases: readonly Case[], pick: (c: Case) => AgentId) {
  const results = cases.map((c) => ({ c, got: pick(c), ok: pick(c) === c[1] }));
  return { ok: results.filter((r) => r.ok).length, total: cases.length, results };
}

function evaluate(
  cases: readonly Case[],
  map: Map<string, number[]>,
  vectors: Vectors,
  tuning: Tuning,
) {
  const scores = (c: Case) => scoresFor(map.get(c[0])!, vectors);
  return {
    keyword: score(cases, (c) => keywordOnly(c[0], c[2])),
    embedding: score(cases, (c) => embeddingOnly(scores(c))),
    hybrid: score(cases, (c) => hybrid(c[0], scores(c), tuning, c[2])),
  };
}

function gridSearch(map: Map<string, number[]>, vectors: Vectors) {
  const cells: { tuning: Tuning; ok: number }[] = [];
  for (let margin = 0; margin <= 0.2001; margin += 0.01) {
    for (let minScore = 0.5; minScore <= 0.8001; minScore += 0.02) {
      const tuning = { margin: +margin.toFixed(2), minScore: +minScore.toFixed(2) };
      cells.push({ tuning, ok: evaluate(DEV, map, vectors, tuning).hybrid.ok });
    }
  }
  const best = Math.max(...cells.map((c) => c.ok));
  const tied = cells.filter((c) => c.ok === best);
  return { best, tuning: tied[Math.floor(tied.length / 2)].tuning, tied: tied.length };
}

function report(label: string, cases: readonly Case[], e: ReturnType<typeof evaluate>) {
  console.log(`\n## ${label} (${cases.length} cas)`);
  for (const k of ['keyword', 'embedding', 'hybrid'] as const)
    console.log(`${k.padEnd(10)} ${pct(e[k].ok, e[k].total)}`);
  const sticky = cases.filter((c) => c[2]);
  for (const k of ['keyword', 'embedding', 'hybrid'] as const) {
    const ok = e[k].results.filter((r) => r.c[2] && r.ok).length;
    console.log(`  suites ${k.padEnd(10)} ${pct(ok, sticky.length)}`);
  }
}

if (stage === 'dev') {
  const { map, vectors } = await vectorsFor([...DEV, ...MUST]);
  const found = gridSearch(map, vectors);
  console.log(
    'réglage retenu sur le jeu de développement:',
    found,
    '\nappels embeddings:',
    stats.calls,
  );
  writeFileSync(FROZEN, JSON.stringify(found.tuning));
  report('développement', DEV, evaluate(DEV, map, vectors, found.tuning));
} else {
  if (!existsSync(FROZEN)) throw new Error('lancer le réglage sur le jeu de développement avant');
  const tuning = JSON.parse(readFileSync(FROZEN, 'utf8')) as Tuning;
  const { map, vectors } = await vectorsFor([...HOLDOUT, ...MUST]);
  const e = evaluate(HOLDOUT, map, vectors, tuning);
  report('jeu de test final', HOLDOUT, e);
  const m = evaluate(MUST, map, vectors, tuning);
  const regress = MUST.filter((c, i) => m.keyword.results[i].ok && !m.hybrid.results[i].ok);
  console.log(
    '\nrégressions sur les cas « doit router »:',
    regress.map((c) => c[0]),
  );
  for (const r of e.hybrid.results.filter((r) => !r.ok))
    console.log(' hybride faux:', r.c[0], '->', r.got, '(attendu', r.c[1] + ')');
  const times: number[] = [];
  for (let i = 0; i < 5; i++) {
    const t = Date.now();
    await embedOne(`test de latence ${i}`, apiKey);
    times.push(Date.now() - t);
  }
  console.log(
    'latence embedding (ms):',
    times.sort((a, b) => a - b),
    'médiane',
    times[2],
    '| appels:',
    stats.calls,
  );
}
