import type { SignalDefinition } from '../../value-objects/signal';
import { SERVICE_BREAKDOWN_SIGNALS } from './signal-catalogue-service-breakdowns';
import { SERVICE_TRAFFIC_SIGNALS } from './signal-catalogue-service-traffic';
import { SERVICE_TURN_SIGNALS } from './signal-catalogue-service-turns';

export const SERVICE_SIGNALS: readonly SignalDefinition[] = [
  ...SERVICE_TURN_SIGNALS,
  ...SERVICE_TRAFFIC_SIGNALS,
  ...SERVICE_BREAKDOWN_SIGNALS,
];
