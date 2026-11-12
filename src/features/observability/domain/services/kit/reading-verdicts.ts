import type { SignalReading } from '../../value-objects/signal';
import type { Def } from './reading-kit';
import { judge } from './signal-stats';

export function judged(
  def: Def,
  id: string,
  value: number | null,
  n: number,
  extra: Partial<SignalReading> = {},
): SignalReading {
  return { id, state: judge(value, n, def(id)), value, n, ...extra };
}

export function stage2Reading(
  def: Def,
  id: string,
  value: number | null,
  measured: number,
  all: number,
  extra: Partial<SignalReading> = {},
): SignalReading {
  if (measured === 0 && all > 0) {
    return { id, state: 'not_measured', value: null, n: 0, ...extra };
  }
  return judged(def, id, value, measured, extra);
}
