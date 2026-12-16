import type { AgentRun, ToolCallRecord } from '../../../shared/agent-runtime';
import { readFinishReason, readServedBy, readSteps, readTraceEvidence } from './read-response';
import { readUsage } from './read-usage';

type Loose = Record<string, unknown>;

function toRecord(chunk: unknown): ToolCallRecord {
  const raw = (chunk ?? {}) as Loose & { payload?: Loose };
  const name = raw.payload?.toolName ?? raw.toolName ?? raw.name ?? 'unknown';
  const input = raw.payload?.args ?? raw.args ?? raw.input ?? {};
  return { name: String(name), input };
}

export function readToolCalls(response: unknown): ToolCallRecord[] | null {
  const shaped = response as { toolCalls?: unknown } | undefined;
  const steps = readSteps(response);
  const perStep = steps?.flatMap((step) => {
    const calls = (step as { toolCalls?: unknown } | null)?.toolCalls;
    return Array.isArray(calls) ? calls : [];
  });
  if (perStep && perStep.length > 0) {
    return perStep.map(toRecord);
  }
  return Array.isArray(shaped?.toolCalls) ? shaped.toolCalls.map(toRecord) : null;
}

function toolErrors(step: unknown): unknown[] {
  const content = (step as { content?: unknown } | null)?.content;
  const parts = Array.isArray(content) ? content : [];
  return parts.filter(
    (part) =>
      (part as { type?: unknown })?.type === 'tool-result' &&
      (part as { output?: { type?: unknown } }).output?.type === 'error-text',
  );
}

function readToolResultsText(response: unknown): string | null {
  const steps = readSteps(response) ?? [];
  const results = steps
    .flatMap((step) => [(step as { toolResults?: unknown } | null)?.toolResults, toolErrors(step)])
    .filter((value) => Array.isArray(value) && value.length > 0);
  try {
    return results.length > 0 ? JSON.stringify(results) : null;
  } catch {
    return null;
  }
}

export function normalizeRun(response: unknown, runId: string, maxSteps: number): AgentRun {
  const steps = readSteps(response);
  const finishReason = readFinishReason(response);
  const cut = finishReason === 'tool-calls' && (steps?.length ?? 0) >= maxSteps;
  return {
    runId,
    status: cut ? 'cut' : 'completed',
    text: String((response as { text?: unknown } | undefined)?.text ?? ''),
    finishReason,
    toolCalls: readToolCalls(response),
    toolResultsText: readToolResultsText(response),
    traceEvidence: readTraceEvidence(response),
    usage: readUsage(response),
    steps: steps?.length ?? null,
    servedBy: readServedBy(response),
    suspension: null,
  };
}
