import type { SignalDefinition } from '../../value-objects/signal';
import { QUALITY_ANSWER_SIGNALS } from './signal-catalogue-quality-answers';
import { QUALITY_TRAJECTORY_SIGNALS } from './signal-catalogue-quality-trajectory';

export const QUALITY_SIGNALS: readonly SignalDefinition[] = [
  ...QUALITY_ANSWER_SIGNALS,
  ...QUALITY_TRAJECTORY_SIGNALS,
];
