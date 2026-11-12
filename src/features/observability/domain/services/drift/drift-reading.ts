import type { SignalReading } from '../../value-objects/signal';
import { percentileOf, type Def } from '../kit/reading-kit';
import { sampleSize, stateOf, type Compare, type Halves, type Pick } from './drift-halves';

function persists(def: Def, id: string, compare: Compare, halves: Halves): boolean {
  const warn = def(id).thresholds?.warn ?? Infinity;
  return [halves.early, halves.late].every((half) => {
    const v = compare(half, halves.previous);
    return v !== null && v > warn;
  });
}

export function driftReading(
  def: Def,
  id: string,
  compare: Compare,
  halves: Halves,
  effect: Record<string, number | null>,
  pick: Pick | null,
): SignalReading {
  const value = compare(halves.current, halves.previous);
  const state = stateOf(def, id, value, halves, pick);
  const flagged = state === 'warn' || state === 'critical';
  const lasting = !flagged || persists(def, id, compare, halves);
  return {
    id,
    state: lasting ? state : 'ok',
    value,
    n: sampleSize(halves, pick),
    detail: { ...effect, persistent: lasting ? 'oui' : 'non' },
  };
}

export function medianShift(halves: Halves, pick: Pick): number | null {
  const a = percentileOf(halves.current, 50, pick);
  const b = percentileOf(halves.previous, 50, pick);
  return a === null || b === null ? null : a - b;
}
