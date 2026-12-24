import { eraseTools } from '../shared/agent-runtime';
import { webSearchEnabled } from '../shared/agent-capabilities';
import { writeAuditLog } from '../infrastructure/audit/audit-log';
import type { WebSearchProvider } from '../features/research/domain/ports/web-search.provider';
import { makeSearchWeb } from '../features/research/application/tools/search-web';
import { createWebSearchQuota } from '../features/research/application/services/web-search-quota';
import { SearxngAdapter } from '../features/research/infrastructure/providers/searxng.adapter';

const UNAVAILABLE_PROVIDER: WebSearchProvider = {
  search: () => Promise.reject(new Error('web search is switched off')),
};

export function buildWebSearchTools() {
  return eraseTools({
    searchWeb: makeSearchWeb({
      provider: webSearchEnabled()
        ? new SearxngAdapter(process.env.SEARXNG_URL as string)
        : UNAVAILABLE_PROVIDER,
      quota: createWebSearchQuota(),
      audit: (entry) => {
        void writeAuditLog({
          action: 'WEB_SEARCH',
          actorId: entry.userId,
          resourceType: 'web_search',
          details: { domains: entry.domainsOnly, redactions: entry.redactions },
        });
      },
    }),
  });
}
