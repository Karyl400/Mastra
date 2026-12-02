import { MAX_FILE_BYTES } from '../../domain/services/attachment-policy';
import { isSlackFileUrl } from '../../domain/services/slack-file-url';

export type DownloadResult =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly reason: 'download_failed' | 'missing_scope' };

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

async function readCapped(response: Response): Promise<Uint8Array | null> {
  const reader = response.body?.getReader();
  if (!reader) {
    return null;
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    total += part.value.byteLength;
    if (total > MAX_FILE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(part.value);
  }
  return Buffer.concat(chunks);
}

function looksLikeLoginPage(response: Response): boolean {
  return (response.headers.get('content-type') ?? '').includes('text/html');
}

async function settle(response: Response): Promise<DownloadResult> {
  if (response.status === 401 || response.status === 403 || looksLikeLoginPage(response)) {
    return { ok: false, reason: 'missing_scope' };
  }
  const bytes = response.ok ? await readCapped(response) : null;
  return bytes ? { ok: true, bytes } : { ok: false, reason: 'download_failed' };
}

export async function downloadSlackFile(
  url: string,
  token: string,
  fetchImpl: FetchLike = fetch,
): Promise<DownloadResult> {
  if (!isSlackFileUrl(url)) {
    return { ok: false, reason: 'download_failed' };
  }
  try {
    const init = {
      headers: { Authorization: `Bearer ${token}` },
      redirect: 'manual' as const,
      signal: AbortSignal.timeout(15_000),
    };
    return await settle(await fetchImpl(url, init));
  } catch {
    return { ok: false, reason: 'download_failed' };
  }
}
