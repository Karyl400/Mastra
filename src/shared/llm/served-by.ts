import { resolveModelIds, type ResolvedModelIds } from './model-fallback';

export type ServedLink = 'groq' | 'google' | 'mistral';

function nonEmpty(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export function readServedModelId(response: unknown): string | null {
  if (!response || typeof response !== 'object') {
    return null;
  }
  const shaped = response as {
    response?: { modelId?: unknown };
    steps?: ReadonlyArray<{ response?: { modelId?: unknown } }>;
  };
  return nonEmpty(shaped.response?.modelId) ?? nonEmpty(shaped.steps?.at(-1)?.response?.modelId);
}

export function classifyServedModel(
  modelId: string | null,
  ids: ResolvedModelIds = resolveModelIds(),
): ServedLink | 'unknown' {
  if (!modelId) {
    return 'unknown';
  }
  const bare = modelId.replace(/^models\//, '');
  if (bare === ids.groq || modelId === ids.groqChainId) {
    return 'groq';
  }
  if (bare.startsWith(ids.gemini) || modelId === ids.googleChainId) {
    return 'google';
  }
  if (bare === ids.mistral || modelId === ids.mistralChainId) {
    return 'mistral';
  }
  return 'unknown';
}
