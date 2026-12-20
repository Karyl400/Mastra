import { tableOf } from '../ports/dashboard-facts.repository';
import type { MetricReading } from '../value-objects/metric';
import { NO_DATA, count, percent, listed } from './recruitment-readings';
import type { RecruitmentFacts } from './recruitment-facts';
import { RECRUITMENT_METRIC_SPECS, type RecruitmentMetricSpec } from './recruitment-metric-specs';

export interface ResolvedRecruitmentMetric extends RecruitmentMetricSpec {
  readonly reading: MetricReading;
}

type Numeric = Exclude<
  {
    [K in keyof RecruitmentFacts]: RecruitmentFacts[K] extends number ? K : never;
  }[keyof RecruitmentFacts],
  never
>;

const COUNTS: Record<string, Numeric> = {
  'recruitment.upcoming': 'upcoming',
  'recruitment.next7Days': 'next7Days',
  'recruitment.sent': 'sentInWindow',
  'recruitment.pending': 'pending',
  'recruitment.requesters': 'requesters',
  'recruitment.feedbackDeclined': 'feedbackDeclined',
};

const RATES: Record<string, readonly [Numeric, Numeric]> = {
  'recruitment.reminderRate': ['reminderWanted', 'sentInWindow'],
  'recruitment.reminderDone': ['reminded', 'reminderWanted'],
  'recruitment.slots': ['slotsBooked', 'slotsOffered'],
  'recruitment.calendarRate': ['calendarLinked', 'sentInWindow'],
  'recruitment.feedbackRate': ['feedbackAnswered', 'feedbackAsked'],
};

function resolve(key: string, f: RecruitmentFacts): MetricReading {
  if (key in COUNTS) {
    return count(f[COUNTS[key]]);
  }
  if (key in RATES) {
    const [part, whole] = RATES[key];
    return percent(f[part], f[whole]);
  }
  if (key === 'recruitment.positions') {
    return listed(f);
  }
  if (key === 'recruitment.perDay') {
    return count(f.upcomingPerDay.reduce((sum, day) => sum + day.count, 0));
  }
  return NO_DATA;
}

function readingFor(spec: RecruitmentMetricSpec, facts: RecruitmentFacts): MetricReading {
  if (!spec.source.derived) {
    return { available: false, gap: spec.source.gap };
  }
  const unreadable = new Set(facts.unreadableTables);
  if (spec.source.from.some((label) => unreadable.has(tableOf(label)))) {
    return { available: false, gap: 'read_failed' };
  }
  return resolve(spec.key, facts);
}

export function buildRecruitmentSnapshot(
  facts: RecruitmentFacts,
): readonly ResolvedRecruitmentMetric[] {
  return RECRUITMENT_METRIC_SPECS.map((spec) => ({ ...spec, reading: readingFor(spec, facts) }));
}
