import { describe, it, expect } from 'vitest';

import { OBSERVABILITY_PAGE } from '../../../src/api/observability-page';
import { readDeploymentCommit } from '../../../src/api/observability.route';

describe('page /observability', () => {
  it('la coquille ne porte aucun chiffre ni aucune donnée', () => {
    expect(OBSERVABILITY_PAGE).toContain('<title>Marcel — observabilité</title>');
    expect(OBSERVABILITY_PAGE).toContain('/observability/signals');
    expect(OBSERVABILITY_PAGE).not.toMatch(/\b\d+\s?ms\b/);
  });

  it('le jeton passe par un en-tête, jamais par l’URL', () => {
    expect(OBSERVABILITY_PAGE).toContain("'Authorization'");
    expect(OBSERVABILITY_PAGE).not.toMatch(/\?token=/);
  });
});

describe('page /observability — onglets', () => {
  it('dix onglets, quatre filtres, et l’état dans le fragment, jamais le jeton', () => {
    for (const label of [
      'Vue d’ensemble',
      'Latence',
      'Tokens et quota',
      'Qualité',
      'Outils',
      'Routage',
      'Fiabilité des modèles',
      'Sécurité et accès',
      'Sans modèle',
      'Plateforme et dérive',
    ]) {
      expect(OBSERVABILITY_PAGE).toContain(label);
    }
    for (const id of ['f-window', 'f-agent', 'f-link', 'f-surface']) {
      expect(OBSERVABILITY_PAGE).toContain(`id="${id}"`);
    }
    expect(OBSERVABILITY_PAGE).toContain('location.hash');
    expect(OBSERVABILITY_PAGE).not.toMatch(/hash[^;]*token/i);
  });

  it('aucune insertion de valeur sans esc()', () => {
    expect(OBSERVABILITY_PAGE).not.toMatch(
      /\+ *(?:d|r|s)\.(?:label|question|action|value)\b(?! *===)/,
    );
  });
});

describe('readDeploymentCommit', () => {
  it('lit VERCEL_GIT_COMMIT_SHA, sinon null', () => {
    expect(readDeploymentCommit({ VERCEL_GIT_COMMIT_SHA: ' abc ' })).toBe('abc');
    expect(readDeploymentCommit({})).toBeNull();
  });
});
