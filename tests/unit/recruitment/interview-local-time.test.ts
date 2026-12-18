import { describe, it, expect } from 'vitest';

import {
  readLocalParts,
  zonedToUtc,
} from '../../../src/features/recruitment/domain/value-objects/interview-local-time';
import { resolveLocalStart } from '../../../src/features/recruitment/domain/value-objects/interview-local-start';

const NOW = new Date('2026-08-14T10:00:00.000Z');
const LAGOS = 'Africa/Lagos';

describe('readLocalParts', () => {
  it('lit une date locale complète', () => {
    expect(readLocalParts('2026-09-15T14:00')).toEqual({
      year: 2026,
      month: 9,
      day: 15,
      hour: 14,
      minute: 0,
    });
  });

  it('accepte les secondes et un espace à la place du T', () => {
    expect(readLocalParts('2026-09-15 14:30:00')?.minute).toBe(30);
  });

  it('lit une date sans année', () => {
    expect(readLocalParts('09-15T14:00')).toEqual({
      year: null,
      month: 9,
      day: 15,
      hour: 14,
      minute: 0,
    });
  });

  it('rend null sur tout ce qui n’est pas une date locale', () => {
    expect(readLocalParts('le 15 septembre')).toBeNull();
    expect(readLocalParts('2026-09-15')).toBeNull();
    expect(readLocalParts('')).toBeNull();
  });
});

describe('zonedToUtc', () => {
  it('convertit selon le fuseau, UTC+1 toute l’année à Lagos', () => {
    const at = zonedToUtc({ year: 2026, month: 9, day: 15, hour: 14, minute: 0 }, LAGOS);
    expect(at?.toISOString()).toBe('2026-09-15T13:00:00.000Z');
  });

  it('suit l’heure d’été et l’heure d’hiver', () => {
    const summer = zonedToUtc(
      { year: 2026, month: 9, day: 15, hour: 14, minute: 0 },
      'Europe/Paris',
    );
    const winter = zonedToUtc(
      { year: 2026, month: 12, day: 15, hour: 14, minute: 0 },
      'Europe/Paris',
    );
    expect(summer?.toISOString()).toBe('2026-09-15T12:00:00.000Z');
    expect(winter?.toISOString()).toBe('2026-12-15T13:00:00.000Z');
  });

  it('rend null pour un jour qui n’existe pas', () => {
    expect(zonedToUtc({ year: 2026, month: 2, day: 30, hour: 9, minute: 0 }, LAGOS)).toBeNull();
    expect(zonedToUtc({ year: 2026, month: 9, day: 15, hour: 25, minute: 0 }, LAGOS)).toBeNull();
  });

  it('rend null pour un fuseau inconnu au lieu de lever', () => {
    expect(
      zonedToUtc({ year: 2026, month: 9, day: 15, hour: 9, minute: 0 }, 'Mars/Olympus'),
    ).toBeNull();
  });
});

describe('resolveLocalStart', () => {
  it('prend l’année courante quand la date est encore à venir', () => {
    const out = resolveLocalStart('09-15T14:00', NOW, LAGOS);
    expect(out).toEqual({ ok: true, at: new Date('2026-09-15T13:00:00.000Z') });
  });

  it('refuse une date sans année passée depuis moins de 7 jours', () => {
    expect(resolveLocalStart('08-11T14:00', NOW, LAGOS)).toEqual({
      ok: false,
      reason: 'date_in_past',
    });
  });

  it('passe à l’année suivante quand la date est passée depuis longtemps', () => {
    const out = resolveLocalStart('03-02T09:00', NOW, LAGOS);
    expect(out).toEqual({ ok: true, at: new Date('2027-03-02T08:00:00.000Z') });
  });

  it('laisse l’année donnée telle quelle, les bornes sont ailleurs', () => {
    const out = resolveLocalStart('2025-03-02T09:00', NOW, LAGOS);
    expect(out).toEqual({ ok: true, at: new Date('2025-03-02T08:00:00.000Z') });
  });

  it('rend invalid_date sur du texte libre', () => {
    expect(resolveLocalStart('jeudi prochain', NOW, LAGOS)).toEqual({
      ok: false,
      reason: 'invalid_date',
    });
  });
});
