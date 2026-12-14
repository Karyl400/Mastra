import type { ToolCallRecord } from '../../../shared/agent-runtime';

export type FakeStep = { readonly call: ToolCallRecord } | { readonly text: string };

export interface Scenario {
  readonly steps: readonly FakeStep[];
  readonly unreadableTrace?: boolean;
}
