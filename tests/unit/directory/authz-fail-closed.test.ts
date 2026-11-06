import { describe, it, expect } from 'vitest';

import {
  authzEnforceFromEnv,
  SlackAccessGuard,
} from '../../../src/features/directory/application/services/access-guard';

describe('AUTHZ_ENFORCE absent en production : la frontière s’applique quand même (fail-closed)', () => {
  it('absente en production Vercel ou Node → appliquée', () => {
    expect(authzEnforceFromEnv({ VERCEL_ENV: 'production' })).toBe(true);
    expect(authzEnforceFromEnv({ NODE_ENV: 'production' })).toBe(true);
  });

  it('absente hors production → observation, comme avant', () => {
    expect(authzEnforceFromEnv({})).toBe(false);
    expect(authzEnforceFromEnv({ VERCEL_ENV: 'preview', NODE_ENV: 'development' })).toBe(false);
  });

  it('une valeur EXPLICITE est respectée, y compris false en production', () => {
    expect(authzEnforceFromEnv({ AUTHZ_ENFORCE: 'true' })).toBe(true);
    expect(authzEnforceFromEnv({ AUTHZ_ENFORCE: 'false', VERCEL_ENV: 'production' })).toBe(false);
    expect(authzEnforceFromEnv({ AUTHZ_ENFORCE: '  ', VERCEL_ENV: 'production' })).toBe(true);
  });

  it('une valeur NON RECONNUE en production ferme (faute de frappe, « on », « enabled »)', () => {
    for (const raw of ['ture', 'on', 'enabled', 'TRUE ', 'oui']) {
      expect(authzEnforceFromEnv({ AUTHZ_ENFORCE: raw, VERCEL_ENV: 'production' }), raw).toBe(true);
    }
  });

  it('hors production, une valeur non reconnue garde le comportement historique (observation)', () => {
    expect(authzEnforceFromEnv({ AUTHZ_ENFORCE: 'on' })).toBe(false);
  });

  describe('les deux moitiés, en production sans la variable', () => {
    const guard = () =>
      new SlackAccessGuard({
        enforce: authzEnforceFromEnv({ VERCEL_ENV: 'production' }),
        hasManager: async () => true,
        resolveSubject: async (id) => ({
          slackUserId: id,
          email: null,
          isBot: false,
          isRestricted: false,
          isUltraRestricted: false,
          isDeleted: false,
          isManager: id === 'U_MGR',
        }),
      });

    it('un non-manager est restreint', async () => {
      const result = await guard().evaluate('U_EMP');
      expect(result.enforced).toBe(true);
      expect(result.effective).not.toBe('full');
    });

    it('le manager garde l’accès complet', async () => {
      const result = await guard().evaluate('U_MGR');
      expect(result.effective).toBe('full');
    });
  });
});
