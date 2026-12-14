import { createTool } from '@mastra/core/tools';
import type { ZodTypeAny } from 'zod';
import type { RequestScope, ToolSpec } from '../../../shared/agent-runtime';

interface MastraExecutionContext {
  readonly requestContext?: RequestScope;
}

export function toMastraTool<I, O>(spec: ToolSpec<I, O>) {
  return createTool({
    id: spec.id,
    description: spec.description,
    inputSchema: spec.inputSchema as unknown as ZodTypeAny,
    ...(spec.outputSchema ? { outputSchema: spec.outputSchema as unknown as ZodTypeAny } : {}),
    ...(spec.optionalFieldsSafe ? {} : { strict: false }),
    execute: async (input: unknown, ctx: MastraExecutionContext | undefined) =>
      spec.execute(input as I, { request: ctx?.requestContext }),
  });
}
