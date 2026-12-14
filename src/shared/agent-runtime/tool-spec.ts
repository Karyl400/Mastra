import type { ZodType } from 'zod';
import type { RequestScope } from './request-scope';

export type ToolEffect = 'read' | 'write-internal' | 'write-external';

export type ToolRight = 'self' | 'manager';

export interface ToolCallContext {
  readonly request: RequestScope | undefined;
}

export interface ToolSpec<I = unknown, O = unknown> {
  readonly id: string;
  readonly description: string;
  readonly effect: ToolEffect;
  readonly requiresApproval: boolean;
  readonly requiredRight?: ToolRight;
  readonly optionalFieldsSafe: boolean;
  readonly inputSchema: ZodType<I>;
  readonly outputSchema?: ZodType<O>;
  readonly execute: (input: I, ctx: ToolCallContext) => Promise<O>;
}
