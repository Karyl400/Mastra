import { describe, expect, it } from 'vitest';

import { devIdentity, DEV_USER_HEADER } from '../agent/lib/dev-identity';

const request = (user?: string) =>
  new Request('http://127.0.0.1/eve/v1/session', {
    headers: user ? { [DEV_USER_HEADER]: user } : {},
  });

describe('identité de test, réservée au serveur de développement', () => {
  it('ignore l’en-tête hors développement', async () => {
    expect(await devIdentity({})(request('proto-manager'))).toBeNull();
  });

  it('rend l’identité déclarée en développement', async () => {
    const auth = await devIdentity({ EVE_DEV: '1' })(request('proto-manager'));
    expect(auth).toMatchObject({ principalId: 'proto-manager', principalType: 'user' });
  });

  it('ignore une identité inconnue', async () => {
    expect(await devIdentity({ EVE_DEV: '1' })(request('someone-else'))).toBeNull();
  });
});
