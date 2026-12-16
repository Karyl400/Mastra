import type { RunUsage } from '../../../shared/agent-runtime';
import { record } from './loose';

function count(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

export function readUsage(response: unknown): RunUsage | null {
  const usage = record(record(response)?.usage);
  if (!usage) {
    return null;
  }
  const details = record(usage.inputTokenDetails);
  return {
    inputTokens: count(usage.inputTokens),
    outputTokens: count(usage.outputTokens),
    cachedInputTokens: count(usage.cachedInputTokens ?? details?.cacheReadTokens),
  };
}
