import { registerQueryEmbedder } from '../../src/shared/llm/query-embedder';
import { LocalTextEmbedder } from '../../src/features/attachment/infrastructure/services/local-text-embedder';
registerQueryEmbedder(new LocalTextEmbedder().asQueryEmbedder());
import { scoreAgents } from '../../src/features/notification/domain/services/routing/hybrid-route';
import { embedExemplars } from '../../src/features/notification/application/services/exemplar-vectors';
import { explainRoute } from '../../src/features/notification/domain/services/agent-routing';
import { createLocalRouteEmbedder } from '../../src/features/notification/infrastructure/providers/local-route-embedder';
import { DEV } from './cases.mjs';

const embedder = createLocalRouteEmbedder();
const vectors = (await embedExemplars(embedder))!;
const queries = (await embedder.embed(DEV.map((c) => c[0])))!;
const rows = DEV.map((c, i) => {
  const s = scoreAgents(queries[i], vectors) as Record<string, number>;
  const sorted = Object.entries(s)
    .filter(([a]) => a !== 'researchAgent' || true)
    .sort((a, b) => b[1] - a[1]);
  const tier = explainRoute(c[0], c[2]);
  return { c, tier, kw: tier.agentId, s, top: sorted[0], second: sorted[1] };
});
for (const r of rows) {
  console.log(
    r.c[1].padEnd(22),
    r.top[0].padEnd(22),
    r.top[1].toFixed(3),
    'écart2',
    (r.top[1] - r.second[1]).toFixed(3),
    r.s[r.c[2] ?? ''] !== undefined ? `sticky ${r.s[r.c[2]!].toFixed(3)}` : '',
    r.tier.tier,
    '|',
    r.c[0],
  );
}
const KT = new Set(['reminder', 'escape', 'channel_invite', 'structural', 'sticky_overridden']);
function pick(r: (typeof rows)[number], floor: number, gap2: number, stickyMargin: number) {
  if (KT.has(r.tier.tier)) {
    return r.kw;
  }
  if (r.top[1] < floor || r.top[1] - r.second[1] < gap2) {
    return r.kw;
  }
  const st = r.c[2] ? r.s[r.c[2]] : undefined;
  if (st !== undefined && r.top[1] - st < stickyMargin) {
    return r.c[2]!;
  }
  return r.top[0];
}
const out: [number, number, number, number][] = [];
for (let floor = 0.8; floor <= 0.93; floor += 0.01) {
  for (let gap2 = 0; gap2 <= 0.04; gap2 += 0.005) {
    for (let sm = 0; sm <= 0.05; sm += 0.005) {
      const ok = rows.filter((r) => pick(r, floor, gap2, sm) === r.c[1]).length;
      out.push([ok, +floor.toFixed(2), +gap2.toFixed(3), +sm.toFixed(3)]);
    }
  }
}
const best = Math.max(...out.map((o) => o[0]));
console.log(
  'meilleur',
  best,
  '/',
  rows.length,
  'cellules à égalité',
  out.filter((o) => o[0] === best).length,
);
console.log(
  out
    .filter((o) => o[0] === best)
    .slice(0, 12)
    .map((o) => o.join(' '))
    .join('\n'),
);
