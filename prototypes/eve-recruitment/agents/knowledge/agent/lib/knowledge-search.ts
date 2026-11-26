import { matchedTermCount } from '../../../../vendor/src/features/knowledge/domain/services/text-search';
import { channelsOf } from '../../../../shared/channels';
import type { Person } from '../../../../shared/people';

const MAX_HITS = 5;

export function searchKnowledge(requester: Person, query: string) {
  const readable = channelsOf(requester.id);
  const hits = readable
    .flatMap((channel) => channel.messages.map((m) => ({ channel: channel.name, m })))
    .map((entry) => ({ ...entry, score: matchedTermCount(entry.m.text, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_HITS);
  if (hits.length === 0) return { status: 'nothing_known' as const };
  return {
    status: 'ok' as const,
    facts: hits.map((h) => `#${h.channel} — ${h.m.speaker} : ${h.m.text}`),
  };
}
