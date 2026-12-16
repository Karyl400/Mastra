import { record } from './loose';

export function readSteps(response: unknown): readonly unknown[] | null {
  const steps = record(response)?.steps;
  return Array.isArray(steps) ? steps : null;
}

export function readServedBy(response: unknown): string | null {
  const shaped = record(response);
  const last = readSteps(response)?.at(-1);
  const id = record(shaped?.response)?.modelId ?? record(record(last)?.response)?.modelId;
  return typeof id === 'string' && id.trim() !== '' ? id.trim() : null;
}

export function readFinishReason(response: unknown): string | null {
  const reason = record(response)?.finishReason;
  return typeof reason === 'string' ? reason : null;
}

export function readTraceEvidence(response: unknown): string | null {
  const trace = record(response);
  if (trace?.steps === undefined && trace?.toolResults === undefined) {
    return null;
  }
  try {
    return JSON.stringify([trace.steps ?? null, trace.toolResults ?? null]);
  } catch {
    return null;
  }
}
