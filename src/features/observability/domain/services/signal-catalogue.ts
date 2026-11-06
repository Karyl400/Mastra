import type { SignalDefinition } from '../value-objects/signal';
import { OPS_SIGNALS } from './signal-catalogue-ops';
import { SERVICE_SIGNALS } from './signal-catalogue-service';

export const SIGNAL_CATALOGUE: readonly SignalDefinition[] = [...SERVICE_SIGNALS, ...OPS_SIGNALS];
