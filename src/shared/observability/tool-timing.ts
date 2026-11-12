import { isDenial } from './tool-denial';
import { recordToolSpan, type ToolOutcome } from './turn-recorder';

const TIMED = Symbol.for('kisso.observability.toolTiming');
type Execute = (...args: unknown[]) => unknown;

export function isTimed(tool: unknown): boolean {
  return typeof tool === 'object' && tool !== null && TIMED in tool;
}

export function withToolTiming<T extends object>(name: string, tool: T): T {
  const execute = (tool as { execute?: unknown }).execute;
  if (typeof execute !== 'function' || isTimed(tool)) {
    return tool;
  }
  const timed = Object.assign(Object.create(Object.getPrototypeOf(tool) as object) as T, tool);
  const run = execute as Execute;
  Object.assign(timed, {
    [TIMED]: true,
    execute: timedExecute<T>(run, tool, name),
  });
  return timed;
}

function timedExecute<T extends object>(
  run: Execute,
  tool: T,
  name: string,
): (...args: unknown[]) => Promise<unknown> {
  return async (...args: unknown[]) => {
    const startedAt = Date.now();
    let outcome: ToolOutcome = 'threw';
    try {
      const result = await run.apply(tool, args);
      outcome = isDenial(result) ? 'denied' : 'ok';
      return result;
    } finally {
      recordToolSpan({ tool: name, durationMs: Date.now() - startedAt, outcome });
    }
  };
}

export function timeTools<T extends Record<string, object>>(tools: T): T {
  return Object.fromEntries(
    Object.entries(tools).map(([name, tool]) => [name, withToolTiming(name, tool)]),
  ) as T;
}
