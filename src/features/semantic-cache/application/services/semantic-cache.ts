import type { AdmissionInput } from '../../domain/services/cache-admission';
import { cacheScope, type CacheScopeParts } from '../../domain/services/cache-scope';
import type { SemanticCacheMode } from '../../domain/services/cache-policy';
import { lookupCachedAnswer, type CacheDeps, type LookupOutcome } from './lookup-cached-answer';
import { rememberAnswer, type RememberOutcome } from './remember-answer';

export interface SemanticCache {
  readonly mode: Exclude<SemanticCacheMode, 'off'>;
  lookup(question: string, parts: Omit<CacheScopeParts, 'generation'>): Promise<LookupOutcome>;
  remember(
    input: AdmissionInput,
    parts: Omit<CacheScopeParts, 'generation'>,
  ): Promise<RememberOutcome>;
  noteServed(id: string): Promise<void>;
}

export interface SemanticCacheOptions extends CacheDeps {
  readonly mode: Exclude<SemanticCacheMode, 'off'>;
  readonly generation: string;
  readonly now?: () => Date;
}

export function makeSemanticCache(options: SemanticCacheOptions): SemanticCache {
  const clock = options.now ?? (() => new Date());
  const scopeOf = (parts: Omit<CacheScopeParts, 'generation'>) =>
    cacheScope({ ...parts, generation: options.generation });
  return {
    mode: options.mode,
    lookup: (question, parts) => lookupCachedAnswer(options, question, scopeOf(parts), clock()),
    remember: (input, parts) => rememberAnswer(options, input, scopeOf(parts), clock()),
    noteServed: (id) => options.repository.recordHit(id),
  };
}
