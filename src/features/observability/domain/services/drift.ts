function normalize(counts: Readonly<Record<string, number>>): Map<string, number> | null {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total === 0) {
    return null;
  }
  return new Map(Object.entries(counts).map(([k, v]) => [k, v / total]));
}

function kl(p: Map<string, number>, m: Map<string, number>): number {
  let sum = 0;
  for (const [key, pk] of p) {
    if (pk > 0) {
      sum += pk * Math.log2(pk / (m.get(key) ?? 1));
    }
  }
  return sum;
}

export function jensenShannon(
  p: Readonly<Record<string, number>>,
  q: Readonly<Record<string, number>>,
): number | null {
  const pn = normalize(p);
  const qn = normalize(q);
  if (!pn || !qn) {
    return null;
  }
  const keys = new Set([...pn.keys(), ...qn.keys()]);
  const m = new Map([...keys].map((k) => [k, ((pn.get(k) ?? 0) + (qn.get(k) ?? 0)) / 2]));
  return Math.round(((kl(pn, m) + kl(qn, m)) / 2) * 1000) / 1000;
}

export function ksStatistic(a: readonly number[], b: readonly number[]): number | null {
  if (a.length === 0 || b.length === 0) {
    return null;
  }
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  const cdf = (sorted: number[], x: number) => sorted.filter((v) => v <= x).length / sorted.length;
  let d = 0;
  for (const x of [...sa, ...sb]) {
    d = Math.max(d, Math.abs(cdf(sa, x) - cdf(sb, x)));
  }
  return Math.round(d * 1000) / 1000;
}
