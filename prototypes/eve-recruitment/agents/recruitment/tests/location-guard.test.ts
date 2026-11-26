import { describe, expect, it } from 'vitest';

import { checkLocationStrict } from '../agent/lib/location-guard';

describe('garde du lieu : tous les liens comptent', () => {
  it('accepte une adresse physique et un lien autorisé', () => {
    expect(checkLocationStrict('Salle 3, 2e étage').ok).toBe(true);
    expect(checkLocationStrict('https://meet.google.com/abc-defg').ok).toBe(true);
    expect(checkLocationStrict(undefined).ok).toBe(true);
  });

  it('refuse un lien non autorisé placé après un lien autorisé', () => {
    expect(checkLocationStrict('https://zoom.us/j/1 puis https://evil.example/x').ok).toBe(false);
  });

  it("refuse une adresse sans schéma qui n'est pas autorisée", () => {
    expect(checkLocationStrict('evil.example/login').ok).toBe(false);
  });

  it('refuse un saut de ligne', () => {
    expect(checkLocationStrict('Salle 3\nhttps://zoom.us/j/1').ok).toBe(false);
  });
});
