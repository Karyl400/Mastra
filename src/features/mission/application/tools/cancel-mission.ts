import { z } from 'zod';

import { defineInternalWrite } from '../../../../shared/agent-runtime';
import { isActiveMission } from '../../domain/entities/mission';
import type { MissionControl, MissionStore } from '../../domain/ports/mission.repository';
import { readRequester } from './mission-requester';

export interface CancelMissionDeps {
  readonly store: MissionStore;
  readonly control: MissionControl;
  readonly now?: () => Date;
}

async function cancelActive(deps: CancelMissionDeps, request: unknown) {
  const who = readRequester(request);
  if (!who) {
    return {
      cancelled: 'none' as const,
      reason: 'no_requester' as const,
      hint: 'Aucun demandeur identifié.',
    };
  }
  const recent = await deps.store.list({ requesterUserId: who.userId }, 5);
  const active = recent.find((mission) => isActiveMission(mission.status));
  if (!active) {
    return { cancelled: 'none' as const, hint: 'Aucune mission en cours à annuler.' };
  }
  const verdict = await deps.control.requestCancel(active.id, (deps.now ?? (() => new Date()))());
  return { cancelled: verdict === 'not_active' || verdict === 'not_found' ? 'none' : verdict };
}

export function makeCancelMission(deps: CancelMissionDeps) {
  return defineInternalWrite({
    id: 'cancelMission',
    description: 'Annule la mission en arrière-plan en cours ou en attente de la personne.',
    inputSchema: z.object({}),
    execute: async (_input, ctx) => cancelActive(deps, ctx.request),
  });
}
