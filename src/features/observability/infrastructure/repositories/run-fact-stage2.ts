import type {
  FailedLinkFact,
  RunFact,
  Surface,
  ToolSpanFact,
} from '../../domain/ports/observability-facts.repository';
import { count, ms, records } from './detail-values';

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

type Stage2Fields = Pick<
  RunFact,
  | 'stage2'
  | 'surface'
  | 'manager'
  | 'routeTier'
  | 'requiredTool'
  | 'threadKey'
  | 'cachedInputTokens'
  | 'failedLinks'
  | 'toolSpans'
  | 'ungrounded'
>;

export function stage2Of(d: Record<string, unknown>): Stage2Fields {
  const route =
    d.route && typeof d.route === 'object' ? (d.route as Record<string, unknown>) : null;
  return {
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
