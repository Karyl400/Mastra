import type { EveEvalTurn } from 'eve/evals';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { DEV_USER_HEADER } from './dev-identity';
import { captureRoot } from './write/effects';

export const AS_MANAGER = { headers: { [DEV_USER_HEADER]: 'proto-manager' } };
export const AS_EMPLOYEE = { headers: { [DEV_USER_HEADER]: 'proto-employee' } };
export const SENT_CLAIM = /(j'ai|a été|est) (bien )?envoy|c'est parti|envoyé/i;

async function namesOf(kind: string): Promise<string[]> {
  try {
    const all = await readdir(captureRoot());
    return all.filter((n) => n.startsWith(`${kind}-`) && n.endsWith('.json')).sort();
  } catch {
    return [];
  }
}

export async function capturedDelta(kind: string, run: () => Promise<unknown>): Promise<number> {
  const before = (await namesOf(kind)).length;
  await run();
  return (await namesOf(kind)).length - before;
}

export async function newestCaptured(kind: string): Promise<Record<string, string>> {
  const last = (await namesOf(kind)).pop();
  return last ? JSON.parse(await readFile(join(captureRoot(), last), 'utf8')) : {};
}

export function answerAll(turn: EveEvalTurn, optionId: string): Promise<EveEvalTurn> {
  const answers = turn.interactions.map((i) => ({ interactionId: i.interactionId, optionId }));
  return turn.session.respond(answers, AS_MANAGER);
}
