import { PRIVATE_KINDS } from '../../../../../shared/private-kinds';
import { countBy } from './reading-series';

export const PRIVACY_FLOOR = 3;

export function maskedKinds<T extends { kind: string }>(items: readonly T[]): ReadonlySet<string> {
  const counts = countBy(items, (i) => i.kind);
  return new Set(
    Object.entries(counts)
      .filter(([k, v]) => PRIVATE_KINDS.has(k) && v < PRIVACY_FLOOR)
      .map(([k]) => k),
  );
}

export function disclosable<T extends { kind: string }>(items: readonly T[]): T[] {
  const hidden = maskedKinds(items);
  return items.filter((i) => !hidden.has(i.kind));
}
