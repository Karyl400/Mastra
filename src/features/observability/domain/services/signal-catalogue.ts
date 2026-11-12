import type { SignalDefinition } from '../value-objects/signal';
import { OPS_SIGNALS } from './ops/signal-catalogue-ops';
import { OVERVIEW_SIGNALS } from './overview/signal-catalogue-overview';
import { DRIFT_SIGNALS } from './drift/signal-catalogue-drift';
import { QUALITY_SIGNALS } from './quality/signal-catalogue-quality';
import { RELIABILITY_SIGNALS } from './reliability/signal-catalogue-reliability';
import { NO_MODEL_SIGNALS, SECURITY_SIGNALS } from './reliability/signal-catalogue-guards';
import { ROUTING_SIGNALS } from './usage/signal-catalogue-routing';
import { SERVICE_SIGNALS } from './latency/signal-catalogue-service';
import { TOKEN_SIGNALS } from './usage/signal-catalogue-tokens';
import { TOOL_SIGNALS } from './quality/signal-catalogue-tools';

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
