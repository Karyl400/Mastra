import { describe, it, expect } from 'vitest';

import {
  failsTrajectory,
  misroutes,
  rephrasings,
  trajectory,
} from '../../../src/features/observability/domain/services/kit/run-derivations';
import { equivalentCostUsd } from '../../../src/features/observability/domain/services/kit/run-costs';
import { savedTokens } from '../../../src/features/observability/domain/services/kit/run-costs';
import { NOW, runFact } from '../../helpers/observability-facts';

const MIN = 60_000;

describe('trajectoire', () => {
  it('outil exigé non appelé', () => {
    const v = trajectory(runFact({ requiredTool: 'generateDocument', toolCalls: [] }))!;
    expect(v.requiredToolMissed).toBe(true);
    expect(failsTrajectory(v)).toBe(true);
  });

  it('plus de 4 appels, ou un outil levé', () => {
    expect(trajectory(runFact({ toolCalls: ['a', 'b', 'c', 'd', 'e'] }))!.tooManyCalls).toBe(true);
    expect(
      trajectory(runFact({ toolSpans: [{ tool: 'a', durationMs: 1, outcome: 'threw' }] }))!
        .toolThrew,
    ).toBe(true);
  });

  it('un tour propre passe ; une ligne ancienne n’est pas mesurée', () => {
    const v = trajectory(runFact({ requiredTool: 'findExpertise', toolCalls: ['findExpertise'] }))!;
    expect(failsTrajectory(v)).toBe(false);
    expect(trajectory(runFact({ stage2: false }))).toBeNull();
  });
});

describe('mauvais aiguillage probable', () => {
  it('outil exigé non câblé sur l’agent servi', () => {
    const r = misroutes([
      runFact({ agentId: 'notificationAgent', requiredTool: 'generateDocument' }),
    ]);
    expect(r).toEqual({ likely: 1, measured: 1 });
  });

  it('changement d’agent sur le même fil en moins de 10 min', () => {
    const r = misroutes([
      runFact({ at: NOW - 20 * MIN, threadKey: 'f1', agentId: 'notificationAgent' }),
      runFact({ at: NOW - 15 * MIN, threadKey: 'f1', agentId: 'onboardingOrchestrator' }),
      runFact({ at: NOW - 2 * MIN, threadKey: 'f1', agentId: 'onboardingOrchestrator' }),
    ]);
    expect(r).toEqual({ likely: 1, measured: 3 });
  });

  it('au-delà de 10 min, ou sur un autre fil, ce n’est pas un aiguillage', () => {
    const r = misroutes([
      runFact({ at: NOW - 30 * MIN, threadKey: 'f1', agentId: 'notificationAgent' }),
      runFact({ at: NOW - 5 * MIN, threadKey: 'f1', agentId: 'onboardingOrchestrator' }),
      runFact({ at: NOW - 4 * MIN, threadKey: 'f2', agentId: 'knowledgeAgent' }),
    ]);
    expect(r.likely).toBe(0);
  });

  it('les lignes anciennes ne sont pas mesurées', () => {
    expect(misroutes([runFact({ stage2: false })])).toEqual({ likely: 0, measured: 0 });
  });
});

describe('reformulation', () => {
  it('deux tours du même fil à moins de 120 s, le second sans outil agissant', () => {
    const r = rephrasings([
      runFact({ at: NOW - 100_000, threadKey: 'f1' }),
      runFact({ at: NOW - 30_000, threadKey: 'f1', actedOn: [] }),
    ]);
    expect(r).toEqual({ count: 1, measured: 2 });
  });

  it('un second tour qui agit n’est pas une reformulation', () => {
    const r = rephrasings([
      runFact({ at: NOW - 100_000, threadKey: 'f1' }),
      runFact({ at: NOW - 30_000, threadKey: 'f1', actedOn: ['generateDocument'] }),
    ]);
    expect(r.count).toBe(0);
  });
});

describe('économies et coût équivalents', () => {
  it('court-circuits × médiane des tokens d’entrée de l’orchestrateur', () => {
    const runs = [1000, 2000, 3000].map((inputTokens) => runFact({ inputTokens }));
    expect(savedTokens(4, runs)).toBe(8000);
    expect(savedTokens(4, [])).toBeNull();
  });

  it('coût : somme par maillon, null sans tokens', () => {
    expect(
      equivalentCostUsd([runFact({ inputTokens: 1_000_000, outputTokens: 0, servedLink: 'groq' })]),
    ).toBeCloseTo(0.15);
    expect(equivalentCostUsd([runFact({ inputTokens: null, outputTokens: null })])).toBeNull();
  });
});
