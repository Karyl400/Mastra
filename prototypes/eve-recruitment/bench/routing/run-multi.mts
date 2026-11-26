import { DEV } from './dev';
import { HOLDOUT } from './holdout';
import { MUST } from './must';
import { MULTI_DEV, type MultiCase } from './multi-dev';
import { MULTI_EXTERNAL } from './multi-external';
import { MULTI_HOLDOUT } from './multi-holdout';
import { detect } from './multi-intent';

const stage = process.argv[2] ?? 'dev';
const singles = [...DEV, ...HOLDOUT, ...MUST].map((c) => c[0]);
const pct = (n: number, d: number) => `${((100 * n) / (d || 1)).toFixed(1)}% (${n}/${d})`;

function evaluate(cases: readonly MultiCase[], label: string) {
  const composite = cases.filter((c) => c[1] !== 'single');
  const sensitive = cases.filter((c) => c[1] === 'sensitive');
  const hard = cases.filter((c) => c[1] === 'single');
  const flagged = (c: MultiCase) => detect(c[0]).plan !== 'single';
  const sensitivePlan = (c: MultiCase) => detect(c[0]).plan === 'read_first_then_human_confirms';
  const misses = composite.filter((c) => !flagged(c));
  const missSens = sensitive.filter((c) => !sensitivePlan(c));
  const falseHard = hard.filter(flagged);
  console.log(`\n## ${label}`);
  console.log('rappel composites      ', pct(composite.length - misses.length, composite.length));
  console.log('rappel sensibles       ', pct(sensitive.length - missSens.length, sensitive.length));
  console.log('faux positifs (difficiles)', pct(falseHard.length, hard.length));
  for (const c of misses) console.log('  manqué:', c[0], JSON.stringify(detect(c[0]).agents));
  for (const c of missSens.filter((m) => !misses.includes(m)))
    console.log('  sensible mal classé:', c[0], JSON.stringify(detect(c[0])));
  for (const c of falseHard)
    console.log('  faux positif:', c[0], JSON.stringify(detect(c[0]).agents));
  return { falseHard: falseHard.length, hard: hard.length };
}

if (stage === 'external') {
  const rows = MULTI_EXTERNAL.map(([t, a, b]) => ({
    t,
    composite: a !== b,
    sensitive: a !== b && (a === 'knowledge' || b === 'knowledge'),
  }));
  const comp = rows.filter((r) => r.composite);
  const sens = rows.filter((r) => r.sensitive);
  const single = rows.filter((r) => !r.composite);
  const flagged = (t: string) => detect(t).plan !== 'single';
  console.log('\n## jeu indépendant (autre auteur)');
  console.log('rappel composites ', pct(comp.filter((r) => flagged(r.t)).length, comp.length));
  console.log(
    'rappel sensibles  ',
    pct(
      sens.filter((r) => detect(r.t).plan === 'read_first_then_human_confirms').length,
      sens.length,
    ),
  );
  console.log('faux positifs     ', pct(single.filter((r) => flagged(r.t)).length, single.length));
  for (const r of comp.filter((x) => !flagged(x.t)))
    console.log('  manqué:', r.t, JSON.stringify(detect(r.t).agents));
  for (const r of sens.filter(
    (x) => flagged(x.t) && detect(x.t).plan !== 'read_first_then_human_confirms',
  ))
    console.log('  sensible mal classé:', r.t);
  for (const r of single.filter((x) => flagged(x.t))) console.log('  faux positif:', r.t);
  process.exit(0);
}
const cases = stage === 'dev' ? MULTI_DEV : MULTI_HOLDOUT;
const r = evaluate(cases, stage === 'dev' ? 'développement' : 'test final');
const falseSingles = singles.filter((t) => detect(t).plan !== 'single');
console.log(
  'faux positifs sur les cas mono-routage existants',
  pct(falseSingles.length, singles.length),
);
for (const t of falseSingles) console.log('  faux positif:', t, JSON.stringify(detect(t).agents));
if (stage !== 'dev') {
  const total = singles.length + r.hard;
  const fp = falseSingles.length + r.falseHard;
  console.log('\nfaux positifs sur l’ensemble mono-routage (critère 1, ≤ 3 %)', pct(fp, total));
}
