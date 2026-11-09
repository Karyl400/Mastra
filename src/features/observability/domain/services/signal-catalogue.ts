import type { SignalDefinition } from '../value-objects/signal';
import { OPS_SIGNALS } from './signal-catalogue-ops';
import { OVERVIEW_SIGNALS } from './signal-catalogue-overview';
import { DRIFT_SIGNALS } from './signal-catalogue-drift';
import { QUALITY_SIGNALS } from './signal-catalogue-quality';
import {
  NO_MODEL_SIGNALS,
  RELIABILITY_SIGNALS,
  SECURITY_SIGNALS,
} from './signal-catalogue-reliability';
import { ROUTING_SIGNALS } from './signal-catalogue-routing';
import { SERVICE_SIGNALS } from './signal-catalogue-service';
import { TOKEN_SIGNALS } from './signal-catalogue-tokens';
import { TOOL_SIGNALS } from './signal-catalogue-tools';

export const SIGNAL_CATALOGUE: readonly SignalDefinition[] = [
  ...OVERVIEW_SIGNALS,
  ...SERVICE_SIGNALS,
  ...TOKEN_SIGNALS,
  ...QUALITY_SIGNALS,
  ...TOOL_SIGNALS,
  ...ROUTING_SIGNALS,
  ...RELIABILITY_SIGNALS,
  ...SECURITY_SIGNALS,
  ...NO_MODEL_SIGNALS,
  ...OPS_SIGNALS,
  ...DRIFT_SIGNALS,
];
