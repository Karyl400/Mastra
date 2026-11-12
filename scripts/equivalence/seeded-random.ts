export type Random = () => number;

export function seeded(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickFrom<T>(r: Random, items: readonly T[]): T {
  return items[Math.floor(r() * items.length)]!;
}

export function maybe<T>(r: Random, probability: number, make: () => T): T | null {
  return r() < probability ? make() : null;
}

export function between(r: Random, low: number, high: number): number {
  return low + Math.floor(r() * (high - low + 1));
}
