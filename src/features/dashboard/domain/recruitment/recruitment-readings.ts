import type { MetricReading } from '../value-objects/metric';
import type { RecruitmentFacts } from './recruitment-facts';

export const NO_DATA: MetricReading = { available: false, gap: 'no_data_yet' };

export const count = (value: number, detail?: string): MetricReading => ({
  available: true,
  value,
  ...(detail ? { detail } : {}),
});

export function percent(part: number, whole: number): MetricReading {
  return whole <= 0
    ? NO_DATA
    : { available: true, value: Math.round((part / whole) * 100), detail: `${part} / ${whole}` };
}

export function listed(facts: RecruitmentFacts): MetricReading {
  return facts.topPositions.length === 0
    ? NO_DATA
    : count(
        facts.topPositions.reduce((sum, p) => sum + p.count, 0),
        facts.topPositions.map((p) => `${p.position} ${p.count}`).join(' · '),
      );
}
