import { describe, expect, it } from 'vitest';
import { DEFAULT_BOUNDS, MAX_TOOLS_PER_AGENT } from '../../../src/shared/agent-runtime';

describe('ports du runtime d’agents', () => {
  it('porte les bornes par défaut de l’architecture commune', () => {
    expect(DEFAULT_BOUNDS).toEqual({ maxSteps: 8, deadlineMs: 60000 });
    expect(MAX_TOOLS_PER_AGENT).toBe(15);
  });
});
