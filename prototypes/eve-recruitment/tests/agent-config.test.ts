import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe("l'agent n'expose qu'un seul outil", () => {
  it('désactive les outils par défaut', () => {
    expect(readFileSync('agent/agent.ts', 'utf8')).toContain('defaultTools: false');
  });

  it('ne porte que schedule_candidate_interview', () => {
    expect(readdirSync('agent/tools')).toEqual(['schedule_candidate_interview.ts']);
  });
});
