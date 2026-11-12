import type { RunFact, ServedLinkFact } from '../../domain/ports/observability-facts.repository';
import { count, ms, strings } from './detail-values';
import { stage2Of } from './run-fact-stage2';

const LINKS: readonly string[] = ['groq', 'google', 'mistral', 'unknown'];

type Details = Record<string, unknown>;

function timingsOf(
  d: Details,
): Pick<RunFact, 'durationMs' | 'queueMs' | 'firstSignalMs' | 'modelMs' | 'postMs'> {
  return {
    durationMs: ms(d.durationMs),
    queueMs: ms(d.queueMs),
    firstSignalMs: ms(d.firstSignalMs),
    modelMs: ms(d.modelMs),
    postMs: ms(d.postMs),
  };
}

function usageOf(
  d: Details,
): Pick<RunFact, 'steps' | 'inputTokens' | 'outputTokens' | 'toolCalls' | 'actedOn'> {
  return {
    steps: ms(d.steps),
    inputTokens: ms(d.inputTokens),
    outputTokens: ms(d.outputTokens),
    toolCalls: strings(d.toolCalls),
    actedOn: strings(d.actedOn),
  };
}

function verdictsOf(
  d: Details,
  status: string,
): Pick<RunFact, 'unsupportedClaim' | 'deliveryPromise' | 'truncated' | 'redacted' | 'blocked'> {
  return {
    unsupportedClaim: typeof d.unsupportedClaim === 'string',
    deliveryPromise: typeof d.deliveryPromise === 'string',
    truncated: d.truncated === true,
    redacted: count(d.redacted),
    blocked: d.blocked === true || status === 'denied',
  };
}

export function toRunFact(
  row: { at: number; status: string; resourceId: string | null },
  details: Details | null,
): RunFact {
  const d = details ?? {};
  const link =
    typeof d.servedLink === 'string' && LINKS.includes(d.servedLink)
      ? (d.servedLink as ServedLinkFact)
      : null;
  return {
    at: row.at,
    status: row.status,
    agentId: row.resourceId,
    ...timingsOf(d),
    servedLink: link,
    ...usageOf(d),
    ...verdictsOf(d, row.status),
    ...stage2Of(d),
  };
}
