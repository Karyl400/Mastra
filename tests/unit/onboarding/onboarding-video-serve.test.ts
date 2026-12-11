import { afterEach, describe, expect, it } from 'vitest';

import {
  parseByteRange,
  serveVideoBytes,
} from '../../../src/features/onboarding/infrastructure/handlers/onboarding-video.route';
import { onboardingVideoUrl } from '../../../src/shared/onboarding-video';

const bytes = new Uint8Array(100).map((_, i) => i);

describe('parseByteRange', () => {
  it('rend null sans en-tête', () => {
    expect(parseByteRange(undefined, 100)).toBeNull();
  });
  it('lit un intervalle fermé', () => {
    expect(parseByteRange('bytes=10-19', 100)).toEqual({ start: 10, end: 19 });
  });
  it('lit un intervalle ouvert', () => {
    expect(parseByteRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 });
  });
  it('lit un suffixe', () => {
    expect(parseByteRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
  });
  it('plafonne la fin à la taille', () => {
    expect(parseByteRange('bytes=50-500', 100)).toEqual({ start: 50, end: 99 });
  });
  it('refuse un début hors fichier', () => {
    expect(parseByteRange('bytes=200-300', 100)).toBe('invalid');
  });
  it('refuse une forme inconnue', () => {
    expect(parseByteRange('items=1-2', 100)).toBe('invalid');
  });
});

describe('serveVideoBytes', () => {
  it('sert tout le fichier en 200', () => {
    const r = serveVideoBytes(bytes, undefined);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('video/mp4');
    expect(r.headers['accept-ranges']).toBe('bytes');
    expect(r.body.byteLength).toBe(100);
  });
  it('sert un intervalle en 206 avec content-range', () => {
    const r = serveVideoBytes(bytes, 'bytes=10-19');
    expect(r.status).toBe(206);
    expect(r.headers['content-range']).toBe('bytes 10-19/100');
    expect(Array.from(r.body)).toEqual(Array.from(bytes.slice(10, 20)));
  });
  it('rend 416 sur un intervalle invalide', () => {
    const r = serveVideoBytes(bytes, 'bytes=200-300');
    expect(r.status).toBe(416);
    expect(r.headers['content-range']).toBe('bytes */100');
  });
});

describe('onboardingVideoUrl sans Vercel', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  it('se déduit de PUBLIC_BASE_URL', () => {
    delete process.env.ONBOARDING_VIDEO_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    process.env.PUBLIC_BASE_URL = 'https://marcel.example.test/';
    expect(onboardingVideoUrl()).toBe(
      'https://marcel.example.test/onboarding/tuto-completion-de-profil.mp4',
    );
  });
  it('reste indéfinie sans aucune base', () => {
    delete process.env.ONBOARDING_VIDEO_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.PUBLIC_BASE_URL;
    expect(onboardingVideoUrl()).toBeUndefined();
  });
});

describe('fichier servi', () => {
  it('correspond au chemin public annoncé', async () => {
    const { ONBOARDING_VIDEO_PATH } = await import('../../../src/shared/onboarding-video');
    const { existsSync } = await import('node:fs');
    expect(existsSync(`public${ONBOARDING_VIDEO_PATH}`)).toBe(true);
  });
});
