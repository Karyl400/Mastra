import { readFile } from 'node:fs/promises';

import { registerApiRoute } from '@mastra/core/server';

import { ONBOARDING_VIDEO_PATH } from '../../../../shared/onboarding-video';

export interface ByteRange {
  readonly start: number;
  readonly end: number;
}

export function parseByteRange(
  header: string | undefined,
  size: number,
): ByteRange | 'invalid' | null {
  if (!header) {
    return null;
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === '' && match[2] === '')) {
    return 'invalid';
  }
  const start = match[1] === '' ? Math.max(0, size - Number(match[2])) : Number(match[1]);
  const end = match[1] === '' || match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  return start > end || start >= size ? 'invalid' : { start, end };
}

export interface ServedVideo {
  readonly status: 200 | 206 | 416;
  readonly headers: Record<string, string>;
  readonly body: Uint8Array;
}

const BASE_HEADERS: Record<string, string> = {
  'content-type': 'video/mp4',
  'accept-ranges': 'bytes',
};

function served(
  status: 200 | 206 | 416,
  extra: Record<string, string>,
  body: Uint8Array,
): ServedVideo {
  return {
    status,
    headers: { ...BASE_HEADERS, 'content-length': String(body.byteLength), ...extra },
    body,
  };
}

export function serveVideoBytes(bytes: Uint8Array, rangeHeader: string | undefined): ServedVideo {
  const size = bytes.byteLength;
  const range = parseByteRange(rangeHeader, size);
  if (range === 'invalid') {
    return served(416, { 'content-range': `bytes */${size}` }, new Uint8Array(0));
  }
  if (range === null) {
    return served(200, {}, bytes);
  }
  const content = `bytes ${range.start}-${range.end}/${size}`;
  return served(206, { 'content-range': content }, bytes.slice(range.start, range.end + 1));
}

let cached: Uint8Array | null = null;

async function loadVideo(): Promise<Uint8Array | null> {
  try {
    cached ??= await readFile('public/onboarding/tuto-completion-de-profil.mp4');
    return cached;
  } catch {
    return null;
  }
}

export const onboardingVideoRoute = registerApiRoute(ONBOARDING_VIDEO_PATH, {
  method: 'GET',
  requiresAuth: false,
  openapi: {
    summary: 'Vidéo d’accueil',
    description: 'Fichier statique public, servi avec prise en charge des intervalles d’octets.',
    tags: ['onboarding'],
    responses: {
      200: { description: 'Vidéo' },
      206: { description: 'Intervalle' },
      404: { description: 'Absente' },
    },
  },
  handler: async (c) => {
    const bytes = await loadVideo();
    if (!bytes) {
      return c.newResponse('Not found', 404, { 'content-type': 'text/plain; charset=utf-8' });
    }
    const served = serveVideoBytes(bytes, c.req.header('range'));
    return c.newResponse(served.body as unknown as ArrayBuffer, served.status, {
      ...served.headers,
      'cache-control': 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
    });
  },
});
