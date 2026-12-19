import type { ZodType, ZodTypeDef } from 'zod';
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
  readonly inputSchema: ZodType<I, ZodTypeDef, unknown>;
  readonly outputSchema?: ZodType<O, ZodTypeDef, unknown>;
  readonly execute: (input: I, ctx: ToolCallContext) => Promise<O>;
}

export function defineTool<I, O>(spec: ToolSpec<I, O>): ToolSpec<I, O> {
  return spec;
}

type ToolBody<I, O> = Omit<ToolSpec<I, O>, 'effect' | 'requiresApproval' | 'optionalFieldsSafe'> & {
  readonly requiresApproval?: boolean;
  readonly optionalFieldsSafe?: boolean;
};

export function defineReadTool<I, O>(body: ToolBody<I, O>): ToolSpec<I, O> {
  return { effect: 'read', requiresApproval: false, optionalFieldsSafe: false, ...body };
}

export function defineInternalWrite<I, O>(body: ToolBody<I, O>): ToolSpec<I, O> {
  return { effect: 'write-internal', requiresApproval: false, optionalFieldsSafe: false, ...body };
}

export function defineExternalWrite<I, O>(
  requiredRight: ToolRight,
  body: ToolBody<I, O>,
): ToolSpec<I, O> {
  return {
    effect: 'write-external',
    requiresApproval: false,
    optionalFieldsSafe: false,
    requiredRight,
    ...body,
  };
}
