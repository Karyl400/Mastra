import { SessionManager, wrapExternalData } from '../../../../shared/security/llm-guardrail';
import type { WebResult } from '../../domain/ports/web-search.provider';

const webSessionManager = new SessionManager();

const WEB_SESSION_ID = 'research-web-content';

const MAX_SNIPPET_CHARS = 300;
const MAX_TITLE_CHARS = 120;

export function formatWebResults(results: readonly WebResult[], preface: string): string {
  const lines = results.map(
    (result, index) =>
      `[${index + 1}] ${result.title.slice(0, MAX_TITLE_CHARS)} — ${result.url}\n${result.snippet.slice(0, MAX_SNIPPET_CHARS)}`,
  );
  return `${preface}\n${wrapExternalData(lines.join('\n\n'), WEB_SESSION_ID, webSessionManager)}`;
}
