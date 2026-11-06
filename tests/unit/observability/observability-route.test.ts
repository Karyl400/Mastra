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

describe('readDeploymentCommit', () => {
  it('lit VERCEL_GIT_COMMIT_SHA, sinon null', () => {
    expect(readDeploymentCommit({ VERCEL_GIT_COMMIT_SHA: ' abc ' })).toBe('abc');
    expect(readDeploymentCommit({})).toBeNull();
  });
});
