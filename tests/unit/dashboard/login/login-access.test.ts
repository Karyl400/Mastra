import { describe, expect, it } from 'vitest';

import {
  pagesFor,
  parseList,
  rulesFromEnv,
  type LoginMember,
} from '../../../../src/features/dashboard/domain/login/login-access';

const base: LoginMember = {
  isBot: false,
  isDeleted: false,
  isRestricted: false,
  isUltraRestricted: false,
  isManager: false,
  isRecruiter: false,
};
const rules = { domains: ['kissohq.com'], admins: [] as string[] };

describe('qui peut se connecter, et à quoi', () => {
  it('le recruteur ne voit que le recrutement', () => {
    expect(pagesFor('a@kissohq.com', { ...base, isRecruiter: true }, rules)).toEqual([
      'recruitment',
    ]);
  });

  it('le manager voit tout', () => {
    expect(pagesFor('n@kissohq.com', { ...base, isManager: true }, rules)).toEqual([
      'global',
      'recruitment',
      'observability',
    ]);
  });

  it('une personne sans rôle ne passe pas', () => {
    expect(pagesFor('a@kissohq.com', base, rules)).toBeNull();
  });

  it('un autre domaine ne passe pas, même manager', () => {
    expect(pagesFor('n@trellix.io', { ...base, isManager: true }, rules)).toBeNull();
  });

  it('un compte désactivé, bot ou invité ne passe pas', () => {
    for (const flag of ['isDeleted', 'isBot', 'isRestricted', 'isUltraRestricted'] as const) {
      expect(
        pagesFor('a@kissohq.com', { ...base, isRecruiter: true, [flag]: true }, rules),
      ).toBeNull();
    }
  });

  it('une adresse inconnue de l’annuaire ne passe pas', () => {
    expect(pagesFor('a@kissohq.com', null, rules)).toBeNull();
  });

  it('la liste administrateur élargit les pages sans donner le rôle', () => {
    const admin = { ...rules, admins: ['k@kissohq.com'] };
    expect(pagesFor('k@kissohq.com', { ...base, isRecruiter: true }, admin)).toContain('global');
    expect(pagesFor('k@kissohq.com', base, admin)).toBeNull();
  });

  it('une adresse de la liste administrateur est exemptée de la règle de domaine', () => {
    const admin = { ...rules, admins: ['k@gmail.com'] };
    expect(pagesFor('k@gmail.com', { ...base, isRecruiter: true }, admin)).toContain('global');
    expect(pagesFor('autre@gmail.com', { ...base, isRecruiter: true }, admin)).toBeNull();
  });

  it('lit les variables sans casse ni espaces, avec kissohq.com par défaut', () => {
    expect(parseList(' A@X.com , b@x.com ,')).toEqual(['a@x.com', 'b@x.com']);
    expect(rulesFromEnv({}).domains).toEqual(['kissohq.com']);
    expect(rulesFromEnv({ DASHBOARD_ADMIN_EMAILS: 'K@kissohq.com' }).admins).toEqual([
      'k@kissohq.com',
    ]);
  });
});
