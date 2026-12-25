import { randomUUID } from 'node:crypto';
import { z } from 'zod';

import { defineInternalWrite } from '../../../../shared/agent-runtime';
import type { Mission } from '../../domain/entities/mission';
import type { MissionQueue, MissionStore } from '../../domain/ports/mission.repository';
import { REFUSAL_HINTS } from '../../domain/services/mission-labels';
import {
  MISSION_DAY_MS,
  admitMission,
  mayStartMission,
} from '../../domain/services/mission-policy';
import { readRequester, type MissionRequester } from './mission-requester';

export interface StartMissionDeps {
  readonly store: MissionStore;
  readonly queue: MissionQueue;
  readonly wake: () => void;
  readonly now?: () => Date;
}

function newMission(who: MissionRequester, goal: string, now: Date): Mission {
  return {
    id: randomUUID(),
    requesterUserId: who.userId,
    channel: who.channel,
    threadTs: who.threadTs,
    goal: goal.trim(),
    accessLevel: who.accessLevel ?? 'readonly',
    status: 'queued',
    result: null,
    error: null,
    cancelRequested: false,
    createdAt: now,
    startedAt: null,
    finishedAt: null,
  };
}

function refused(reason: keyof typeof REFUSAL_HINTS) {
  return { started: false as const, reason, hint: REFUSAL_HINTS[reason] };
}

async function start(deps: StartMissionDeps, request: unknown, goal: string) {
  const who = readRequester(request);
  if (!who) {
    return refused('no_requester');
  }
  if (!mayStartMission(who.accessLevel)) {
    return refused('not_allowed');
  }
  const now = (deps.now ?? (() => new Date()))();
  const since = new Date(now.getTime() - MISSION_DAY_MS);
  const reason = admitMission({
    goal,
    createdToday: await deps.store.countCreatedSince(who.userId, since),
    hasActive: await deps.queue.hasActive(who.userId),
  });
  if (reason) {
    return refused(reason);
  }
  await deps.store.save(newMission(who, goal, now));
  deps.wake();
  return { started: true as const, hint: 'Dis que tu préviens dans ce fil quand c’est fini.' };
}

export function makeStartMission(deps: StartMissionDeps) {
  return defineInternalWrite({
    id: 'startMission',
    description:
      'Lance en arrière-plan une tâche longue de recherche web et prévient dans le fil à la fin. À utiliser quand la personne demande une mission, une veille ou « préviens-moi quand c’est fait ».',
    inputSchema: z.object({ goal: z.string().min(5).max(500) }),
    execute: async ({ goal }, ctx) => start(deps, ctx.request, goal),
  });
}
