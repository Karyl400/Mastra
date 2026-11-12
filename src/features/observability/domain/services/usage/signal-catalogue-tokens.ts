import type { SignalDefinition } from '../../value-objects/signal';
import { TOKEN_COST_SIGNALS } from './signal-catalogue-tokens-cost';
import { TOKEN_VOLUME_SIGNALS } from './signal-catalogue-tokens-volume';

export const TOKEN_SIGNALS: readonly SignalDefinition[] = [
  ...TOKEN_VOLUME_SIGNALS,
  ...TOKEN_COST_SIGNALS,
];
