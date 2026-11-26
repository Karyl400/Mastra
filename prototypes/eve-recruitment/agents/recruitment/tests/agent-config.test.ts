import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe("l'agent n'expose qu'un seul outil", () => {
  it('désactive les outils par défaut', () => {
    expect(readFileSync(new URL('../agent/agent.ts', import.meta.url), 'utf8')).toContain(
      'defaultTools: false',
    );
  });

  it('ne porte que schedule_candidate_interview', () => {
    expect(readdirSync(new URL('../agent/tools', import.meta.url))).toEqual([
      'schedule_candidate_interview.ts',
    ]);
  });
});
