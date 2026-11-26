import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const MODEL = 'models/gemini-embedding-001';
const URL_BASE = `https://generativelanguage.googleapis.com/v1beta/${MODEL}`;
const CACHE = new URL('./.vectors.json', import.meta.url);
const DIMS = 768;
const BATCH = 100;

export interface EmbedStats {
  calls: number;
}

export const stats: EmbedStats = { calls: 0 };

function loadCache(): Record<string, number[]> {
  return existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
}

function normalize(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0));
  return values.map((v) => v / norm);
}

async function embedBatch(texts: string[], apiKey: string): Promise<number[][]> {
  const requests = texts.map((text) => ({
    model: MODEL,
    content: { parts: [{ text }] },
    taskType: 'SEMANTIC_SIMILARITY',
    outputDimensionality: DIMS,
  }));
  stats.calls += 1;
  const res = await fetch(`${URL_BASE}:batchEmbedContents`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ requests }),
  });
  if (!res.ok) throw new Error(`embedding ${res.status}`);
  const json = (await res.json()) as { embeddings: { values: number[] }[] };
  return json.embeddings.map((e) => normalize(e.values));
}

export async function embedAll(
  texts: readonly string[],
  apiKey: string,
): Promise<Map<string, number[]>> {
  const cache = loadCache();
  const missing = [...new Set(texts)].filter((t) => !cache[t]);
  for (let i = 0; i < missing.length; i += BATCH) {
    const chunk = missing.slice(i, i + BATCH);
    const vectors = await embedBatch(chunk, apiKey);
    chunk.forEach((text, index) => (cache[text] = vectors[index]));
  }
  if (missing.length) writeFileSync(CACHE, JSON.stringify(cache));
  return new Map(texts.map((t) => [t, cache[t]]));
}

export async function embedOne(text: string, apiKey: string): Promise<number[]> {
  const [vector] = await embedBatch([text], apiKey);
  return vector;
}
