import type { SignalDefinition } from '../value-objects/signal';
import { OPS_SIGNALS } from './signal-catalogue-ops';
import { OVERVIEW_SIGNALS } from './signal-catalogue-overview';
import { QUALITY_SIGNALS } from './signal-catalogue-quality';
import { SERVICE_SIGNALS } from './signal-catalogue-service';
import { TOKEN_SIGNALS } from './signal-catalogue-tokens';

export const SIGNAL_CATALOGUE: readonly SignalDefinition[] = [
  ...OVERVIEW_SIGNALS,
  ...SERVICE_SIGNALS,
  ...TOKEN_SIGNALS,
  ...QUALITY_SIGNALS,
  ...OPS_SIGNALS,
];
