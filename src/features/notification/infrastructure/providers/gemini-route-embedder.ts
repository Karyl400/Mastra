import { logger } from '../../../../shared/logger';
import {
  createEmbeddingRouter,
  keywordRouter,
  type EmbeddingRouter,
} from '../../application/services/embedding-router';
import type { RouteEmbedder } from '../../domain/ports/route-embedder.port';
import { buildSemanticRouterFromEnv } from './local-route-embedder';

const MODEL = 'models/gemini-embedding-001';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/${MODEL}:batchEmbedContents`;
const DIMENSIONS = 768;
const TIMEOUT_MS = 1500;
const BATCH = 100;

const normalize = (values: number[]): number[] => {
  const norm = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0)) || 1;
  return values.map((value) => value / norm);
};

async function embedBatch(apiKey: string, texts: readonly string[]): Promise<number[][]> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      requests: texts.map((text) => ({
        model: MODEL,
        content: { parts: [{ text }] },
        taskType: 'SEMANTIC_SIMILARITY',
        outputDimensionality: DIMENSIONS,
      })),
    }),
  });
  if (!response.ok) {
    throw new Error(`embedding ${response.status}`);
  }
  const json = (await response.json()) as { embeddings: { values: number[] }[] };
  return json.embeddings.map((entry) => normalize(entry.values));
}

export function createGeminiRouteEmbedder(apiKey: string): RouteEmbedder {
  return {
    async embed(texts) {
      try {
        const out: number[][] = [];
        for (let i = 0; i < texts.length; i += BATCH) {
          out.push(...(await embedBatch(apiKey, texts.slice(i, i + BATCH))));
        }
        return out;
      } catch (error) {
        logger.warn('Gemini route embedding failed', { error: String(error) });
        return null;
      }
    },
  };
}

export function buildEmbeddingRouterFromEnv(): EmbeddingRouter | undefined {
  const local = buildSemanticRouterFromEnv(keywordRouter);
  if (local) {
    return local;
  }
  const apiKey = process.env.GOOGLE_GEMINI_API_KEY;
  if (process.env.ROUTING_EMBEDDINGS !== 'on' || !apiKey) {
    return undefined;
  }
  return createEmbeddingRouter(createGeminiRouteEmbedder(apiKey));
}
