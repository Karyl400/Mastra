import { generateText, jsonSchema, tool, type LanguageModel } from 'ai';
import type { ModelWithRetries } from '@mastra/core/agent';

import { errorMessage } from '../errors';
import { logger } from '../logger';
import { makeModelChain } from './model-fallback';

export const LINK_PROBE_TIMEOUT_MS = 15_000;

export interface LinkHealth {
  readonly id: string;
  readonly ok: boolean;
  readonly ms: number;
  readonly error?: string;
}

export type LinkProbe = (entry: Pick<ModelWithRetries, 'id' | 'model'>) => Promise<LinkHealth>;

const PING_TOOL = tool({
  description: 'Signale que tu es en service.',
  inputSchema: jsonSchema<{ status: string }>({
    type: 'object',
    properties: { status: { type: 'string' } },
    required: ['status'],
    additionalProperties: false,
  }),
});

function describeError(error: unknown): string {
  const status = (error as { statusCode?: unknown } | undefined)?.statusCode;
  const message = errorMessage(error);
  const prefix = typeof status === 'number' ? String(status) + ' ' : '';
  return (prefix + message).slice(0, 200);
}

export const probeLink: LinkProbe = async (entry) => {
  const id = entry.id ?? 'inconnu';
  const started = Date.now();
  try {
    const result = await generateText({
      model: entry.model as LanguageModel,
      prompt: 'Appelle l’outil ping avec status "ok". Ne réponds rien d’autre.',
      tools: { ping: PING_TOOL },
      toolChoice: 'required',
      maxOutputTokens: 500,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(LINK_PROBE_TIMEOUT_MS),
    });
    const called = result.toolCalls.some((call) => call.toolName === 'ping');
    return {
      id,
      ok: called,
      ms: Date.now() - started,
      ...(called ? {} : { error: 'aucun appel d’outil' }),
    };
  } catch (error) {
    return { id, ok: false, ms: Date.now() - started, error: describeError(error) };
  }
};

export async function probeModelChain(
  chain: ReadonlyArray<Pick<ModelWithRetries, 'id' | 'model'>> = makeModelChain(),
  probe: LinkProbe = probeLink,
): Promise<LinkHealth[]> {
  const results = await Promise.all(
    chain.map(async (entry) => {
      const first = await probe(entry);
      return first.ok ? first : probe(entry);
    }),
  );

  for (const link of results) {
    if (!link.ok) {
      logger.error('Santé des modèles — maillon de la chaîne HORS SERVICE', {
        chainId: link.id,
        ms: link.ms,
        error: link.error,
      });
    }
  }

  logger.info('Santé des modèles — sonde quotidienne', {
    healthy: results.filter((link) => link.ok).length,
    total: results.length,
    links: results.map((link) => `${link.id}:${link.ok ? 'ok' : 'KO'}:${link.ms}ms`),
  });

  return results;
}
