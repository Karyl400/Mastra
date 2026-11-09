import { runInTurn } from '../../../../shared/observability/turn-recorder';
import type { AgentTurnState } from './handler-internals';

export async function callAgentModel<R>(
  state: AgentTurnState,
  generate: () => Promise<R>,
): Promise<R> {
  state.modelStartedAt = Date.now();
  const { value, turn } = await runInTurn(generate);
  state.modelEndedAt = Date.now();
  state.turn = turn;
  return value;
}
