import { recordToolSpan, type ToolOutcome } from './turn-recorder';

const TIMED = Symbol.for('kisso.observability.toolTiming');
const DENIAL_REASONS: ReadonlySet<string> = new Set([
  'not_authorized',
  'forbidden',
  'requester_denied',
]);

type Execute = (...args: unknown[]) => unknown;

export function isDenial(result: unknown): boolean {
  if (typeof result !== 'object' || result === null) {
    return false;
  }
  const reason = (result as { reason?: unknown }).reason;
  return typeof reason === 'string' && DENIAL_REASONS.has(reason);
}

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
    execute: async (...args: unknown[]) => {
      const startedAt = Date.now();
      let outcome: ToolOutcome = 'threw';
      try {
        const result = await run.apply(tool, args);
        outcome = isDenial(result) ? 'denied' : 'ok';
        return result;
      } finally {
        recordToolSpan({ tool: name, durationMs: Date.now() - startedAt, outcome });
      }
    },
  });
  return timed;
}

export function timeTools<T extends Record<string, object>>(tools: T): T {
  return Object.fromEntries(
    Object.entries(tools).map(([name, tool]) => [name, withToolTiming(name, tool)]),
  ) as T;
}
