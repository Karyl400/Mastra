import { randomUUID } from 'node:crypto';

import {
  admissionRefusal,
  type AdmissionInput,
  type AdmissionRefusal,
} from '../../domain/services/cache-admission';
import { CACHE_TTL_MS } from '../../domain/services/cache-policy';
import { normalizeQuestion } from '../../domain/services/question-normalizer';
import type { CacheDeps } from './lookup-cached-answer';

export type RememberOutcome =
  | { readonly stored: true }
  | { readonly stored: false; readonly reason: AdmissionRefusal | 'duplicate' | 'embed_failed' };

export async function rememberAnswer(
  deps: CacheDeps,
  input: AdmissionInput,
  scope: string,
  now: Date,
): Promise<RememberOutcome> {
  const refusal = admissionRefusal(input);
  if (refusal) {
    return { stored: false, reason: refusal };
  }
  const known = await deps.repository.findByScope(scope, now);
  const wanted = normalizeQuestion(input.question);
  if (known.some((entry) => normalizeQuestion(entry.question) === wanted)) {
    return { stored: false, reason: 'duplicate' };
  }
  const [embedding] = await deps.embedder.embed([wanted]).catch(() => []);
  if (!embedding) {
    return { stored: false, reason: 'embed_failed' };
  }
  await deps.repository.save({
    id: randomUUID(),
    scope,
    question: input.question.trim(),
    embedding,
    answer: input.answer,
    hits: 0,
    expiresAt: new Date(now.getTime() + CACHE_TTL_MS),
  });
  return { stored: true };
}
