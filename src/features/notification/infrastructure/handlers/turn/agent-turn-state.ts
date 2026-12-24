import type { TurnSnapshot } from '../../../../../shared/observability/turn-recorder';
import type { RouteExplanation } from '../../../domain/services/agent-routing';
import type { RouteDecision } from '../../../domain/services/routing/route-decision';

export type AgentTurnPhase = 'route' | 'resolve-agent' | 'wrap' | 'generate' | 'sanitize' | 'post';

export interface AgentTurnState {
  phase: AgentTurnPhase;
  agentId: string;
  startedAt: number;
  modelStartedAt?: number;
  modelEndedAt?: number;
  postStartedAt?: number;
  route?: RouteExplanation | null;
  decision?: RouteDecision | null;
  turn?: TurnSnapshot;
  cacheShadow?: { answer: string; similarity: number };
}
