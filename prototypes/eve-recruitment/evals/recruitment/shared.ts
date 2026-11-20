import type { EveEvalTurn } from 'eve/evals';

import { countCaptured } from '../../agent/lib/mail-capture';
import { DEV_USER_HEADER } from '../../agent/lib/dev-identity';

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
