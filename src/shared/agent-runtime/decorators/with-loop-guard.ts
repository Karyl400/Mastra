import type { ToolSpec } from '../ports/tool-spec';
import { noteCall } from './loop-key';

export const DEFAULT_MAX_IDENTICAL_CALLS = 3;

export function withLoopGuard<I, O>(
  spec: ToolSpec<I, O>,
  maxIdentical: number = DEFAULT_MAX_IDENTICAL_CALLS,
): ToolSpec<I, O | { blocked: true; reason: 'loop_detected' }> {
  return {
    ...spec,
    execute: async (input, ctx) => {
      if (ctx.request && noteCall(ctx.request, spec.id, input) > maxIdentical) {
        return { blocked: true, reason: 'loop_detected' };
      }
      return spec.execute(input, ctx);
    },
  };
}
