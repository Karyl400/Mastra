import type { FilterDimension } from '../services/fact-filters';

export type ReadingValue = number | string | null;
export type SignalLayer = 'service' | 'freshness' | 'health' | 'idempotence';
export type SignalState =
  'ok' | 'warn' | 'critical' | 'insufficient_sample' | 'no_data_yet' | 'not_measured';
export type SignalUnit =
  'ms' | 'percent' | 'count' | 'per_day' | 'hours' | 'ratio' | 'text' | 'usd';
export type SignalTab =
  | 'overview'
  | 'latency'
  | 'tokens'
  | 'quality'
  | 'tools'
  | 'routing'
  | 'reliability'
  | 'security'
  | 'no_model'
  | 'platform';
export const SIGNAL_TABS: readonly SignalTab[] = [
  'overview',
  'latency',
  'tokens',
  'quality',
  'tools',
  'routing',
  'reliability',
  'security',
  'no_model',
  'platform',
];
export interface SignalThresholds {
  readonly warn: number;
  readonly critical?: number;
  readonly direction: 'above' | 'below';
  readonly justification: string;
}
export interface SignalDefinition {
  readonly id: string;
  readonly layer: SignalLayer;
  readonly tab: SignalTab;
  readonly filterableBy: readonly FilterDimension[];
  readonly label: string;
  readonly question: string;
  readonly owner: 'manager' | 'developer';
  readonly frequency: 'per_message' | 'daily' | 'per_run';
  readonly window: '24h' | '7d' | '14d';
  readonly unit: SignalUnit;
  readonly minSample: number;
  readonly thresholds: SignalThresholds | null;
  readonly persistence: number;
  readonly action: string;
  readonly source: { readonly from: readonly string[] } | { readonly notMeasured: string };
}
export interface SeriesPoint {
  readonly day: string;
  readonly value: number | null;
  readonly n: number;
}
export interface SignalReading {
  readonly id: string;
  readonly state: SignalState;
  readonly value: ReadingValue;
  readonly n: number;
  readonly detail?: Readonly<Record<string, ReadingValue>>;
  readonly histogram?: readonly { readonly le: number | null; readonly count: number }[];
  readonly series?: readonly SeriesPoint[];
  readonly breakdown?: Readonly<Record<string, ReadingValue>>;
  readonly unfiltered?: readonly FilterDimension[];
}
