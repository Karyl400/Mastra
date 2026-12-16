import { RequestContext } from '@mastra/core/request-context';
import type { RequestScope } from '../../../shared/agent-runtime';

class ScopeContext extends RequestContext {
  constructor(private readonly scope: RequestScope) {
    super();
  }

  override get(key: string): never {
    return this.scope.get(key) as never;
  }

  override set(key: string, value: unknown): void {
    this.scope.set(key, value);
  }
}

export function asRequestContext(scope: RequestScope | undefined): RequestContext | undefined {
  if (!scope) {
    return undefined;
  }
  return scope instanceof RequestContext ? scope : new ScopeContext(scope);
}
