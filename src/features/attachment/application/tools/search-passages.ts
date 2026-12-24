import type { StoredChunk } from '../../domain/ports/chunk-index.repository';
import { wrapDocumentText } from '../services/untrusted-document';
import { searchChunks, type SearchDeps } from '../services/search-chunks';

export interface PassageSearchScope {
  readonly conversationKey: string;
  readonly requesterId: string;
  readonly mayReadOthers: boolean;
}

export interface PassageSearchRequest extends PassageSearchScope {
  readonly query: string;
}

function citation(chunk: StoredChunk): string {
  return `[${chunk.documentTitle} > ${chunk.section}]`;
}

export async function presentPassages(deps: SearchDeps, request: PassageSearchRequest) {
  const found = await searchChunks(deps, request.conversationKey, request.query).catch(() => []);
  const allowed = found.filter(
    (chunk) => request.mayReadOthers || chunk.ownerSlackUserId === request.requesterId,
  );
  if (allowed.length === 0) {
    return null;
  }
  const body = allowed.map((chunk) => `${citation(chunk)}\n${chunk.text}`).join('\n---\n');
  return {
    found: true as const,
    mode: 'search' as const,
    passages: allowed.length,
    content: wrapDocumentText(
      body,
      `${allowed.length} passage(s) les plus proches. Cite la source entre crochets.`,
    ),
  };
}

export async function searchIfAsked(
  deps: { readonly search?: SearchDeps },
  query: string | undefined,
  scope: PassageSearchScope,
) {
  return query && deps.search ? presentPassages(deps.search, { ...scope, query }) : null;
}
