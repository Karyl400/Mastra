export interface CacheScopeParts {
  readonly agentId: string;
  readonly accessLevel: string | undefined;
  readonly generation: string;
}

export function cacheScope(parts: CacheScopeParts): string {
  return [parts.agentId, parts.accessLevel ?? 'unknown', parts.generation].join('|');
}
