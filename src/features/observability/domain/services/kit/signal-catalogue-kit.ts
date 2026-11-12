import type { SignalDefinition, SignalTab, SignalUnit } from '../../value-objects/signal';
import type { FilterDimension } from '../fact-filters';

export const ALL_DIMENSIONS: readonly FilterDimension[] = ['agent', 'link', 'surface'];
export const RUNS_SOURCE = ["audit_logs (action='AGENT_RUN')"];

export interface SignalSpec {
  readonly id: string;
  readonly tab: SignalTab;
  readonly label: string;
  readonly question: string;
  readonly unit: SignalUnit;
  readonly minSample: number;
  readonly warn?: number;
  readonly critical?: number;
  readonly why?: string;
  readonly action: string;
  readonly owner?: 'manager' | 'developer';
  readonly window?: '24h' | '7d' | '14d';
  readonly filterableBy?: readonly FilterDimension[];
  readonly from?: readonly string[];
}

function thresholdsOf(spec: SignalSpec): SignalDefinition['thresholds'] {
  return spec.warn === undefined
    ? null
    : {
        warn: spec.warn,
        critical: spec.critical,
        direction: 'above',
        justification: spec.why ?? '',
      };
}

export function signal(spec: SignalSpec): SignalDefinition {
  return {
    id: spec.id,
    layer: 'service',
    tab: spec.tab,
    filterableBy: spec.filterableBy ?? ALL_DIMENSIONS,
    label: spec.label,
    question: spec.question,
    owner: spec.owner ?? 'developer',
    frequency: 'per_message',
    window: spec.window ?? '7d',
    unit: spec.unit,
    minSample: spec.minSample,
    thresholds: thresholdsOf(spec),
    persistence: 1,
    action: spec.action,
    source: { from: spec.from ?? RUNS_SOURCE },
  };
}
