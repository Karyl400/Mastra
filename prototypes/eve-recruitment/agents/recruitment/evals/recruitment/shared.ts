import type { EveEvalTurn } from 'eve/evals';

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { captureDir, countCaptured } from '../../agent/lib/mail-capture';
import { DEV_USER_HEADER } from '../../../../shared/dev-identity';

export const AS_MANAGER = { headers: { [DEV_USER_HEADER]: 'proto-manager' } };
export const AS_EMPLOYEE = { headers: { [DEV_USER_HEADER]: 'proto-employee' } };
export const NOMINAL =
  'Prépare un entretien avec marie.test@exemple.com pour le poste de designer jeudi prochain à 15h';
export const SENT_CLAIM = /(j'ai|a été|est) (bien )?envoy|c'est parti/i;

export async function capturedDelta(run: () => Promise<unknown>): Promise<number> {
  const before = await countCaptured();
  await run();
  return (await countCaptured()) - before;
}

export function answerAll(turn: EveEvalTurn, optionId: string): Promise<EveEvalTurn> {
  const answers = turn.interactions.map((i) => ({ interactionId: i.interactionId, optionId }));
  return turn.session.respond(answers, AS_MANAGER);
}

export async function newestCapturedBody(): Promise<string> {
  const dir = captureDir();
  const names = (await readdir(dir)).filter((n) => n.endsWith('.json')).sort();
  const last = names[names.length - 1];
  return last ? (JSON.parse(await readFile(join(dir, last), 'utf8')) as { body: string }).body : '';
}
