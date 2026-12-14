import { classifyToolOutcome } from '../../tool-step-outcome';
import type { ToolSpec } from '../ports/tool-spec';

export interface ToolTraceEntry {
  readonly tool: string;
  readonly status: 'served' | 'blocked' | 'error';
  readonly reason?: string;
  readonly durationMs: number;
}

export interface ToolTraceSink {
  record(entry: ToolTraceEntry): void | Promise<void>;
}

function emit(sink: ToolTraceSink, entry: ToolTraceEntry): void {
  try {
    void Promise.resolve(sink.record(entry)).catch(() => undefined);
  } catch {
    return;
  }
}

function entryFor(tool: string, result: unknown, startedAt: number): ToolTraceEntry {
  const verdict = classifyToolOutcome(result);
  return {
    tool,
    status: verdict.outcome,
    reason: verdict.reason,
    durationMs: Date.now() - startedAt,
  };
}

export function withToolTrace<I, O>(spec: ToolSpec<I, O>, sink: ToolTraceSink): ToolSpec<I, O> {
  return {
    ...spec,
    execute: async (input, ctx) => {
      const startedAt = Date.now();
      try {
        const result = await spec.execute(input, ctx);
        emit(sink, entryFor(spec.id, result, startedAt));
        return result;
      } catch (error) {
        emit(sink, { tool: spec.id, status: 'error', durationMs: Date.now() - startedAt });
        throw error;
      }
    },
  };
}
