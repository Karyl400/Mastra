import type { SignalDefinition } from '../../value-objects/signal';
import { OPS_DELIVERY_SIGNALS } from './signal-catalogue-ops-delivery';
import { OPS_HEALTH_SIGNALS } from './signal-catalogue-ops-health';

export const OPS_SIGNALS: readonly SignalDefinition[] = [
  ...OPS_HEALTH_SIGNALS,
  ...OPS_DELIVERY_SIGNALS,
];
