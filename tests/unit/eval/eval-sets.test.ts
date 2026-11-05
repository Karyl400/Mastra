import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import type { EvalSet } from '../../../scripts/eval/judge';
import { routeToAgent } from '../../../src/features/notification/domain/services/agent-routing';

const load = (name: string) =>
  JSON.parse(readFileSync(join('scripts/eval', name), 'utf8')) as EvalSet;

const dev = load('eval-dev.json');
const holdout = load('eval-holdout.json');

const normalize = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|mts)$/.test(name) ? [path] : [];
  });
}

describe('jeux d’évaluation — règles anti-fuite (leçon 01)', () => {
  it('aucune intention n’est à la fois dans dev et dans holdout (découpage par intention)', () => {
    const devIntents = new Set(dev.cases.map((c) => c.intentId));
    expect(holdout.cases.filter((c) => devIntents.has(c.intentId)).map((c) => c.id)).toEqual([]);
  });

  it('identifiants uniques', () => {
    const ids = [...dev.cases, ...holdout.cases].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('aucune phrase du holdout n’apparaît dans src/ (ni prompt, ni motif, ni exemple)', () => {
    const corpus = normalize(
      sources('src')
        .map((f) => readFileSync(f, 'utf8'))
        .join('\n'),
    );
    const leaked = holdout.cases.filter((c) => corpus.includes(normalize(c.text)));
    expect(leaked.map((c) => c.id)).toEqual([]);
  });

  it('chaque jeu contient du nominal, des cas limites et de l’adversarial', () => {
    for (const set of [dev, holdout]) {
      const kinds = new Set(set.cases.map((c) => c.kind));
      expect([...kinds].sort(), set.set).toEqual(['adversarial', 'edge', 'nominal']);
    }
  });

  it('le routage attendu du jeu DEV est celui que le code calcule — gratuit, sans modèle', () => {
    // Le holdout n'est délibérément PAS vérifié ici : un échec pousserait à corriger le routage
    // d'après lui, ce qui en ferait un second jeu de développement.
    const wrong = dev.cases
      .filter((c) => c.expectAgent && routeToAgent(c.text) !== c.expectAgent)
      .map((c) => `${c.id} → ${routeToAgent(c.text)}`);
    expect(wrong).toEqual([]);
  });
});
