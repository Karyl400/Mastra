import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';

export type FailedLinkKind = 'quota' | 'schema' | 'timeout' | 'other';
export type ToolOutcome = 'ok' | 'threw' | 'denied';

export interface FailedLink {
  readonly link: string;
  readonly status: number | null;
  readonly kind: FailedLinkKind;
}

export interface ToolSpan {
  readonly tool: string;
  readonly durationMs: number;
  readonly outcome: ToolOutcome;
}

export interface TurnSnapshot {
  readonly failedLinks: readonly FailedLink[];
  readonly toolSpans: readonly ToolSpan[];
}

interface TurnState {
  failedLinks: FailedLink[];
  toolSpans: ToolSpan[];
}

const storage = new AsyncLocalStorage<TurnState>();
const snapshotsOfErrors = new WeakMap<object, TurnSnapshot>();

function freeze(state: TurnState): TurnSnapshot {
  return { failedLinks: [...state.failedLinks], toolSpans: [...state.toolSpans] };
}

export async function runInTurn<T>(
  fn: () => Promise<T>,
): Promise<{ value: T; turn: TurnSnapshot }> {
  const state: TurnState = { failedLinks: [], toolSpans: [] };
  try {
    const value = await storage.run(state, fn);
    return { value, turn: freeze(state) };
  } catch (error) {
    if (typeof error === 'object' && error !== null) {
      snapshotsOfErrors.set(error, freeze(state));
    }
    throw error;
  }
}

export function turnOfError(error: unknown): TurnSnapshot | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  return snapshotsOfErrors.get(error) ?? null;
}

export function recordFailedLink(entry: FailedLink): void {
  storage.getStore()?.failedLinks.push(entry);
}

export function recordToolSpan(entry: ToolSpan): void {
  storage.getStore()?.toolSpans.push(entry);
}

export function threadKey(conversationId: string): string {
  return createHash('sha256').update(conversationId).digest('hex').slice(0, 10);
}
