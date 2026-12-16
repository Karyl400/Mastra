import type { ToolSpec } from './ports/tool-spec';

export type ErasedTools<T> = { readonly [K in keyof T]: ToolSpec };

export function eraseTools<T extends Record<string, object>>(tools: T): ErasedTools<T> {
  return tools as unknown as ErasedTools<T>;
}
