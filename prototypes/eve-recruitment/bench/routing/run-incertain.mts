import { readFileSync } from 'node:fs';

import { embedAll, stats } from './embed';
import { EXEMPLARS, type AgentId } from './exemplars';
import { EXEMPLARS_WITH_NEAR } from './exemplars-near';
import { HOLDOUT } from './holdout';
import { MUST, type Case } from './must';
import { NEAR_MISS } from './near-miss';
import {
  hybrid,
  hybridWithUncertainty,
  keywordOnly,
  scoresFor,
  type Tuning,
  type Vectors,
} from './router';

const env = readFileSync(new URL('../../../../.env', import.meta.url), 'utf8');
const apiKey = env.match(/^GOOGLE_GEMINI_API_KEY=(.*)$/m)![1].replace(/["']/g, '');
const frozen = JSON.parse(
  readFileSync(new URL('./frozen.json', import.meta.url), 'utf8'),
) as Tuning;
const tuning = { ...frozen, gap: 0.05 };

const all = [...NEAR_MISS, ...HOLDOUT, ...MUST];
const texts = [...Object.values(EXEMPLARS_WITH_NEAR).flat(), ...all.map((c) => c[0])];
const map = await embedAll(texts, apiKey);
const vec = (set: Record<AgentId, readonly string[]>): Vectors =>
  Object.fromEntries(
    Object.entries(set).map(([a, t]) => [a, t.map((x) => map.get(x)!)]),
  ) as Vectors;
const base = vec(EXEMPLARS);
const near = vec(EXEMPLARS_WITH_NEAR);

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}% (${n}/${d})` : 'n/a');

function forced(cases: readonly Case[], v: Vectors) {
  const wrong = cases.filter(
    (c) => hybrid(c[0], scoresFor(map.get(c[0])!, v), tuning, c[2]) !== c[1],
  );
  return wrong;
}
function withZone(cases: readonly Case[], v: Vectors) {
  const out = cases.map((c) => ({
    c,
    got: hybridWithUncertainty(c[0], scoresFor(map.get(c[0])!, v), tuning, c[2]),
  }));
  const unc = out.filter((r) => r.got === 'uncertain');
  const routed = out.filter((r) => r.got !== 'uncertain');
  return { out, unc, routed, okRouted: routed.filter((r) => r.got === r.c[1]).length };
}

console.log('réglages:', tuning);
for (const [label, cases] of [
  ['near-miss (test)', NEAR_MISS],
  ['holdout (non-régression)', HOLDOUT],
  ['must (non-régression)', MUST],
] as const) {
  console.log(`\n## ${label} — ${cases.length} cas`);
  const kw = cases.filter((c) => keywordOnly(c[0], c[2]) !== c[1]).length;
  const f2 = forced(cases, base);
  const z3 = withZone(cases, base);
  const z4 = withZone(cases, near);
  const f4 = forced(cases, near);
  console.log(`1 mots-clés            faux: ${kw}`);
  console.log(`2 hybride forcé        faux: ${f2.length}`);
  console.log(
    `3 + incertain          routés ${pct(z3.okRouted, z3.routed.length)} | incertain ${pct(z3.unc.length, cases.length)}`,
  );
  console.log(
    `4 + incertain + near   routés ${pct(z4.okRouted, z4.routed.length)} | incertain ${pct(z4.unc.length, cases.length)}`,
  );
  console.log(`  (hybride forcé avec near-exemplars: faux ${f4.length})`);
  const caught = f2.filter(
    (c) => z4.unc.some((r) => r.c === c) || z4.out.find((r) => r.c === c)?.got === c[1],
  );
  console.log(
    `  erreurs de 2 évitées par 4 (incertain ou corrigées): ${caught.length}/${f2.length}`,
  );
  if (label.startsWith('near')) {
    for (const r of z4.out.filter((r) => r.got !== r.c[1]))
      console.log(
        `   ${r.got === 'uncertain' ? '?' : 'X'} ${r.c[0]} -> ${r.got} (attendu ${r.c[1]})`,
      );
  }
}
console.log('\nappels embeddings:', stats.calls);
