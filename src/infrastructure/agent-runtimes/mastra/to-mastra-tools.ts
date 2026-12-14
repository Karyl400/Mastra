import type { ToolSpec } from '../../../shared/agent-runtime';
import { timeTools } from '../../../shared/observability/tool-timing';
import { toMastraTool } from './to-mastra-tool';

type MastraTool = ReturnType<typeof toMastraTool>;

type Adapted<T> = {
  [K in keyof T]: T[K] extends ToolSpec<never, never> ? MastraTool : T[K];
};

function isToolSpec(value: unknown): value is ToolSpec {
  return typeof value === 'object' && value !== null && 'effect' in value && 'inputSchema' in value;
}

export function toMastraTools<T extends Record<string, object>>(tools: T): Adapted<T> {
  const entries = Object.entries(tools).map(([name, tool]) => [
    name,
    isToolSpec(tool) ? toMastraTool(tool) : tool,
  ]);
  return timeTools(Object.fromEntries(entries)) as Adapted<T>;
}
