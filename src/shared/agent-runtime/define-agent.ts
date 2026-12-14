import { DEFAULT_BOUNDS, type AgentSpec, type RunBounds } from './agent-spec';
import {
  assertExternalWritesGuarded,
  assertNoAggregateReadWithExternalWrite,
  assertToolCeiling,
} from './define-agent-rules';
import type { ToolSpec } from './tool-spec';

export interface AgentDefinition {
  readonly id: string;
  readonly instructions: string;
  readonly tools: readonly ToolSpec[];
  readonly bounds?: Partial<RunBounds>;
}

export function defineAgent(definition: AgentDefinition): AgentSpec {
  assertToolCeiling(definition.id, definition.tools);
  assertExternalWritesGuarded(definition.id, definition.tools);
  assertNoAggregateReadWithExternalWrite(definition.id, definition.tools);
  return {
    id: definition.id,
    instructions: definition.instructions,
    tools: definition.tools,
    bounds: { ...DEFAULT_BOUNDS, ...definition.bounds },
  };
}
