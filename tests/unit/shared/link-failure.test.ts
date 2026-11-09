import { describe, it, expect } from 'vitest';

import { classifyLinkFailure } from '../../../src/shared/observability/link-failure';

const withStatus = (statusCode: number, message = 'x') =>
  Object.assign(new Error(message), { statusCode });

describe('classifyLinkFailure', () => {
  it.each([
    [withStatus(429), 429, 'quota'],
    [withStatus(503, 'RESOURCE_EXHAUSTED: quota'), 503, 'quota'],
    [new Error('Rate limit reached for tokens per day'), null, 'quota'],
    [withStatus(400), 400, 'schema'],
    [withStatus(422), 422, 'schema'],
    [Object.assign(new Error('aborted'), { name: 'AbortError' }), null, 'timeout'],
    [new Error('request timed out'), null, 'timeout'],
    [withStatus(500), 500, 'other'],
    ['chaîne', null, 'other'],
  ])('%s → %s / %s', (error, status, kind) => {
    expect(classifyLinkFailure(error)).toEqual({ status, kind });
  });

  it('lit le statut sur la cause quand l’erreur l’enveloppe', () => {
    const wrapped = Object.assign(new Error('retry'), { cause: withStatus(429) });
    expect(classifyLinkFailure(wrapped)).toEqual({ status: 429, kind: 'quota' });
  });
});
