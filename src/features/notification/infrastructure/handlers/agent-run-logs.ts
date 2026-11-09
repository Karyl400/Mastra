import { logger } from '../../../../shared/logger';

export function logSanitizerVerdicts(
  safeOutput: { redacted: string[]; strippedUrls: string[] },
  context: { agentId: string; channel: string },
): void {
  if (safeOutput.redacted.length > 0) {
    logger.error('Agent output carried internal markers — response replaced', {
      ...context,
      markers: safeOutput.redacted,
    });
  }

  if (safeOutput.strippedUrls.length > 0) {
    logger.error('Agent output carried fabricated links — links removed', {
      ...context,
      hosts: safeOutput.strippedUrls,
    });
  }
}

export function logResponseShape(
  shape: { empty: boolean; truncated: boolean },
  context: {
    agentId: string;
    channel: string;
    durationMs: number;
    steps: number | null;
    length: number;
  },
): void {
  const { agentId, channel, durationMs, steps, length } = context;

  if (shape.empty) {
    logger.error('Le modèle n’a rien produit — refus neutre rendu par défaut', {
      agentId,
      channel,
      durationMs,
      steps,
    });
  }

  if (shape.truncated) {
    logger.warn('Réponse coupée par le plafond de sortie du fournisseur', {
      agentId,
      channel,
      length,
    });
  }
}

export function readSteps(response: unknown): number | null {
  const steps = (response as { steps?: unknown }).steps;
  return Array.isArray(steps) ? steps.length : null;
}

export function readOutputTokens(response: unknown): number | null {
  const usage = (response as { usage?: { outputTokens?: unknown } }).usage;
  return typeof usage?.outputTokens === 'number' ? usage.outputTokens : null;
}

export function readInputTokens(response: unknown): number | null {
  const usage = (response as { usage?: { inputTokens?: unknown } }).usage;
  return typeof usage?.inputTokens === 'number' ? usage.inputTokens : null;
}

export function readCachedInputTokens(response: unknown): number | null {
  const usage = (
    response as {
      usage?: { cachedInputTokens?: unknown; inputTokenDetails?: { cacheReadTokens?: unknown } };
    }
  ).usage;
  const cached = usage?.cachedInputTokens ?? usage?.inputTokenDetails?.cacheReadTokens;
  return typeof cached === 'number' ? cached : null;
}

export function readToolResultsText(response: unknown): string | null {
  const trace = response as { toolResults?: unknown; steps?: unknown } | undefined;
  const steps = Array.isArray(trace?.steps) ? trace.steps : [];
  const results = [
    trace?.toolResults,
    ...steps.map((step) => (step as { toolResults?: unknown } | null)?.toolResults),
  ].filter((value) => Array.isArray(value) && value.length > 0);
  if (results.length === 0) {
    return null;
  }
  try {
    return JSON.stringify(results);
  } catch {
    return null;
  }
}
