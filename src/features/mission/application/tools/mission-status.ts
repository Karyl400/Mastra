import { z } from 'zod';

import { defineReadTool } from '../../../../shared/agent-runtime';
import type { Mission } from '../../domain/entities/mission';
import type { MissionStore } from '../../domain/ports/mission.repository';
import { STATUS_LABELS, clip } from '../../domain/services/mission-labels';
import { readRequester } from './mission-requester';

const MINE_LIMIT = 3;
const ALL_LIMIT = 5;

function summary(mission: Mission, withOwner: boolean) {
  return {
    status: STATUS_LABELS[mission.status],
    goal: clip(mission.goal, 80),
    ...(withOwner ? { requester: `<@${mission.requesterUserId}>` } : {}),
  };
}

async function listMissions(store: MissionStore, request: unknown, scope: 'mine' | 'all') {
  const who = readRequester(request);
  if (!who) {
    return {
      found: false as const,
      hint: 'Aucun demandeur identifié : dis que tu ne peux pas répondre ici.',
    };
  }
  const everyone = scope === 'all' && who.accessLevel === 'full';
  const rows = await store.list(
    everyone ? {} : { requesterUserId: who.userId },
    everyone ? ALL_LIMIT : MINE_LIMIT,
  );
  if (rows.length === 0) {
    return { found: false as const, hint: 'Aucune mission enregistrée.' };
  }
  return { found: true as const, missions: rows.map((row) => summary(row, everyone)) };
}

export function makeMissionStatus(store: MissionStore) {
  return defineReadTool({
    id: 'missionStatus',
    description:
      'Donne l’état des dernières missions en arrière-plan de la personne. scope « all » : toutes les missions, réservé au manager.',
    inputSchema: z.object({ scope: z.enum(['mine', 'all']).default('mine') }),
    execute: async ({ scope }, ctx) => listMissions(store, ctx.request, scope),
  });
}
