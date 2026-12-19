import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

import {
  MANAGER_ONLY_AGENTS,
  managerOnlyRefusal,
} from '../../../src/features/notification/domain/services/manager-only-agents';
import { AGENT_TOOLS } from '../../../src/shared/agent-capabilities';

describe('agent réservé au manager — refus écrit en CODE, à zéro token', () => {
  it('un demandeur non manager reçoit le refus, qui nomme qui peut le faire', () => {
    const reply = managerOnlyRefusal('recruitmentAgent', 'readonly');
    expect(reply).toMatch(/Nazer/);
    expect(managerOnlyRefusal('recruitmentAgent', undefined)).toBe(reply);
  });

  it('le manager passe, et les autres agents ne sont jamais concernés', () => {
    expect(managerOnlyRefusal('recruitmentAgent', 'full')).toBeNull();
    expect(managerOnlyRefusal('onboardingOrchestrator', 'readonly')).toBeNull();
  });

  it('chaque agent déclaré existe, et CHACUN de ses outils exige le droit d’agir sans dossier propre', () => {
    // Le raccourci n'est légitime que si l'agent ne peut RIEN faire pour un non-manager.
    // Si un outil sans cette garde lui est câblé un jour, ce test rougit au lieu que le
    // raccourci prive la personne d'une capacité réelle.
    for (const agentId of MANAGER_ONLY_AGENTS) {
      const tools = AGENT_TOOLS[agentId];
      expect(tools, agentId).toBeDefined();
      expect(tools).toEqual([
        'scheduleCandidateInterview',
        'cancelCandidateInterview',
        'rescheduleCandidateInterview',
        'offerInterviewSlots',
      ]);
    }
    const source = readFileSync(
      'src/features/recruitment/application/tools/schedule-candidate-interview.ts',
      'utf8',
    );
    expect(source).toMatch(/if \(!canManageInterviews\(requestContext\)\)/);
    const cancelFlow = readFileSync(
      'src/features/recruitment/application/services/cancel-interview-flow.ts',
      'utf8',
    );
    expect(cancelFlow).toMatch(/if \(!canManageInterviews\(ctx\)\)/);
  });
});
