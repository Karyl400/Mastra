import { describe, it, expect } from 'vitest';

import {
  factCheckEmails,
  UNVERIFIED_EMAIL_PLACEHOLDER,
  UNAVAILABLE_VALUE,
} from '../../../src/features/notification/domain/services/email-fact-check';

describe('contrôle factuel des adresses — une adresse sort seulement si une donnée la porte', () => {
  it('le cas réel du 2026-10-29 : « Email : karyls2? [Veuillez vérifier] » ne sort plus', () => {
    const out = factCheckEmails('*Nom :* Karyl\n*Email :* karyls2? [Veuillez vérifier]', '');
    expect(out.text).toBe(`*Nom :* Karyl\n*Email :* ${UNAVAILABLE_VALUE}`);
    expect(out.malformed).toBe(1);
  });

  it('une adresse présente dans les preuves sort intacte, même en lien Slack', () => {
    const answer = '*Email :* <mailto:Karyl@Kisso.com|karyl@kisso.com>';
    const out = factCheckEmails(answer, '{"email":"karyl@kisso.com"}');
    expect(out.text).toBe(answer);
    expect(out.unsupported).toEqual([]);
  });

  it('une adresse absente des preuves est retirée, lien Slack compris', () => {
    const out = factCheckEmails(
      'Écris-lui à <mailto:invente@kisso.com|invente@kisso.com> ou à vrai@kisso.com.',
      'vrai@kisso.com',
    );
    expect(out.text).toBe(`Écris-lui à ${UNVERIFIED_EMAIL_PLACEHOLDER} ou à vrai@kisso.com.`);
    expect(out.unsupported).toEqual(['invente@kisso.com']);
  });

  it('preuves illisibles (null) : on ne retire aucune adresse — pas de démenti sans preuve', () => {
    const out = factCheckEmails('Son adresse : x@y.com', null);
    expect(out.text).toBe('Son adresse : x@y.com');
    expect(out.unsupported).toEqual([]);
  });

  it('une absence déclarée honnêtement n’est pas réécrite', () => {
    for (const value of ['non renseigné', 'inconnu', 'aucun', '—', 'non disponible']) {
      const out = factCheckEmails(`Email : ${value}`, '');
      expect(out.text, value).toBe(`Email : ${value}`);
      expect(out.malformed).toBe(0);
    }
  });

  it('une prose qui contient le mot email n’est pas une étiquette', () => {
    const answer = 'Je peux t’envoyer le document par email : dis-moi si tu préfères.';
    expect(factCheckEmails(answer, '').text).toBe(answer);
  });
});
