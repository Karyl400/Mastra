import type { WebResult, WebSearchProvider } from '../../domain/ports/web-search.provider';

const TIMEOUT_MS = 8000;

interface SearxngPayload {
  readonly results?: readonly { title?: unknown; url?: unknown; content?: unknown }[];
}

function toResult(item: { title?: unknown; url?: unknown; content?: unknown }): WebResult | null {
  if (typeof item.url !== 'string' || !/^https?:\/\//i.test(item.url)) {
    return null;
  }
  return {
    title: typeof item.title === 'string' ? item.title : item.url,
    url: item.url,
    snippet: typeof item.content === 'string' ? item.content : '',
  };
}

export class SearxngAdapter implements WebSearchProvider {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async search(query: string, limit: number): Promise<WebResult[]> {
    const url = new URL('/search', this.baseUrl);
    url.search = new URLSearchParams({ q: query, format: 'json', language: 'fr' }).toString();
    const response = await this.fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) {
      throw new Error(`SearXNG a répondu ${response.status}`);
    }
    const payload = (await response.json()) as SearxngPayload;
    const results = (payload.results ?? []).map(toResult);
    return results.filter((result): result is WebResult => result !== null).slice(0, limit);
  }
}
