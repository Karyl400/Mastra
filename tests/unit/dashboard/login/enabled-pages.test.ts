import { describe, it, expect } from 'vitest';
import {
  createDisabledPagesMiddleware,
  enabledPages,
  pageOfPath,
} from '../../../../src/shared/dashboard-login/enabled-pages';
import {
  pagesFor,
  rulesFromEnv,
} from '../../../../src/features/dashboard/domain/login/login-access';

const manager = {
  isBot: false,
  isDeleted: false,
  isRestricted: false,
  isUltraRestricted: false,
  isManager: true,
};

async function status(raw: string | undefined, path: string): Promise<number> {
  let nexted = false;
  const res = await createDisabledPagesMiddleware(() => raw)(
    { req: { raw: new Request(`https://x.test${path}`) } },
    async () => {
      nexted = true;
    },
  );
  return res ? res.status : nexted ? 200 : 0;
}

describe('pages du tableau de bord activées', () => {
  it('sans réglage, tout est servi', () => {
    expect(enabledPages(undefined)).toEqual(['global', 'recruitment', 'observability']);
  });
  it('ne garde que les pages nommées', () => {
    expect(enabledPages(' Recruitment ')).toEqual(['recruitment']);
  });
  it('associe chaque chemin à sa page', () => {
    expect(pageOfPath('/dashboard')).toBe('global');
    expect(pageOfPath('/dashboard/metrics')).toBe('global');
    expect(pageOfPath('/dashboard/recruitment/metrics')).toBe('recruitment');
    expect(pageOfPath('/observability/signals')).toBe('observability');
    expect(pageOfPath('/dashboard/login/request')).toBeNull();
  });
  it('répond 404 sur une page désactivée et laisse passer le reste', async () => {
    expect(await status('recruitment', '/dashboard')).toBe(404);
    expect(await status('recruitment', '/dashboard/metrics')).toBe(404);
    expect(await status('recruitment', '/observability')).toBe(404);
    expect(await status('recruitment', '/dashboard/recruitment')).toBe(200);
    expect(await status('recruitment', '/dashboard/login/request')).toBe(200);
    expect(await status(undefined, '/dashboard')).toBe(200);
  });
  it('un manager ne reçoit que les pages activées', () => {
    const rules = rulesFromEnv({ DASHBOARD_PAGES: 'recruitment' } as NodeJS.ProcessEnv);
    expect(pagesFor('a@kissohq.com', manager, rules)).toEqual(['recruitment']);
  });
  it('refuse l’entrée si aucune page ne reste', () => {
    const rules = { domains: ['kissohq.com'], admins: [], pages: [] as never[] };
    expect(pagesFor('a@kissohq.com', manager, rules)).toBeNull();
  });
});
