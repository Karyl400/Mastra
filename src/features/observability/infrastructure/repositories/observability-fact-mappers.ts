import type {
  FailedLinkFact,
  RunFact,
  ServedLinkFact,
  Surface,
  ToolSpanFact,
} from '../../domain/ports/observability-facts.repository';

const LINKS: readonly string[] = ['groq', 'google', 'mistral', 'unknown'];

export function parseSqliteTime(raw: string): number | null {
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? at : null;
}

export function parseDetails(raw: unknown): Record<string, unknown> | null | 'unreadable' {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw === 'object') {
    return raw as Record<string, unknown>;
  }
  try {
    const parsed: unknown = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : 'unreadable';
  } catch {
    return 'unreadable';
  }
}

export function ms(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

export function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

const TIERS: readonly string[] = [
  'reminder',
  'escape',
  'channel_invite',
  'structural',
  'sticky',
  'sticky_overridden',
  'topic',
  'default',
];
const KINDS: readonly string[] = ['quota', 'schema', 'timeout', 'other'];
const OUTCOMES_TOOL: readonly string[] = ['ok', 'threw', 'denied'];

function strings(value: unknown): readonly string[] | null {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : null;
}

function records(value: unknown): Record<string, unknown>[] | null {
  return Array.isArray(value)
    ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object')
    : null;
}

function surfaceOf(value: unknown): Surface | null {
  return value === 'dm' || value === 'channel' ? value : null;
}

function failedLinksOf(value: unknown): FailedLinkFact[] | null {
  return (
    records(value)?.map((l) => ({
      link: typeof l.link === 'string' ? l.link : 'unknown',
      status: typeof l.status === 'number' ? l.status : null,
      kind: (KINDS.includes(String(l.kind)) ? l.kind : 'other') as FailedLinkFact['kind'],
    })) ?? null
  );
}

function toolSpansOf(value: unknown): ToolSpanFact[] | null {
  return (
    records(value)
      ?.filter((s) => typeof s.tool === 'string' && OUTCOMES_TOOL.includes(String(s.outcome)))
      .map((s) => ({
        tool: s.tool as string,
        durationMs: ms(s.durationMs) ?? 0,
        outcome: s.outcome as ToolSpanFact['outcome'],
      })) ?? null
  );
}

function ungroundedOf(value: unknown): RunFact['ungrounded'] {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const u = value as Record<string, unknown>;
  return { checked: count(u.checked), missing: count(u.missing) };
}

export function toRunFact(
  row: { at: number; status: string; resourceId: string | null },
  details: Record<string, unknown> | null,
): RunFact {
  const d = details ?? {};
  const route =
    d.route && typeof d.route === 'object' ? (d.route as Record<string, unknown>) : null;
  const link =
    typeof d.servedLink === 'string' && LINKS.includes(d.servedLink)
      ? (d.servedLink as ServedLinkFact)
      : null;
  return {
    at: row.at,
    status: row.status,
    agentId: row.resourceId,
    durationMs: ms(d.durationMs),
    queueMs: ms(d.queueMs),
    firstSignalMs: ms(d.firstSignalMs),
    modelMs: ms(d.modelMs),
    postMs: ms(d.postMs),
    servedLink: link,
    steps: ms(d.steps),
    inputTokens: ms(d.inputTokens),
    outputTokens: ms(d.outputTokens),
    toolCalls: strings(d.toolCalls),
    actedOn: strings(d.actedOn),
    unsupportedClaim: typeof d.unsupportedClaim === 'string',
    deliveryPromise: typeof d.deliveryPromise === 'string',
    truncated: d.truncated === true,
    redacted: count(d.redacted),
    blocked: d.blocked === true || row.status === 'denied',
    stage2: typeof d.threadKey === 'string',
    surface: surfaceOf(d.surface),
    manager: typeof d.accessLevel === 'string' ? d.accessLevel === 'full' : null,
    routeTier: route && TIERS.includes(String(route.tier)) ? String(route.tier) : null,
    requiredTool: route && typeof route.requiredTool === 'string' ? route.requiredTool : null,
    threadKey: typeof d.threadKey === 'string' ? d.threadKey : null,
    cachedInputTokens: ms(d.cachedInputTokens),
    failedLinks: failedLinksOf(d.failedLinks),
    toolSpans: toolSpansOf(d.toolSpans),
    ungrounded: ungroundedOf(d.ungrounded),
  };
}
