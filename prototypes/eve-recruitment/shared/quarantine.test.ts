import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { findOutboundTools } from '../vendor/src/features/knowledge/domain/services/outbound-tool-quarantine';

const AGENTS = ['recruitment', 'knowledge', 'notification', 'onboarding'] as const;
const AGGREGATE_READS = [
  'get_channel_history',
  'get_user_conversations',
  'search_knowledge',
  'list_channels',
];
const READ_PREFIX = /^(find|get|list|read|search)/;
const SINGLE_PERSON_READS = [
  'find_employee_by_email',
  'find_person_by_name',
  'find_expertise',
  'get_employee_profile',
  'get_notification_history',
];

function toolsOf(agent: string): string[] {
  const dir = new URL(`../agents/${agent}/agent/tools`, import.meta.url);
  return readdirSync(dir).map((file) => file.replace(/\.ts$/, ''));
}

describe('quarantaine, vérifiée sur les quatre agents', () => {
  it("aucun agent n'a à la fois un outil sortant et une lecture agrégée", () => {
    for (const agent of AGENTS) {
      const tools = toolsOf(agent);
      const hasOutbound = findOutboundTools(tools).length > 0;
      const hasAggregate = tools.some((tool) => AGGREGATE_READS.includes(tool));
      expect(hasOutbound && hasAggregate, agent).toBe(false);
    }
  });

  it('la connaissance ne porte aucun outil sortant', () => {
    expect(findOutboundTools(toolsOf('knowledge'))).toEqual([]);
  });

  it('le recrutement ne porte aucune lecture', () => {
    expect(toolsOf('recruitment').filter((tool) => READ_PREFIX.test(tool))).toEqual([]);
  });

  it('dérogation : à côté d’un envoi, seules les lectures bornées à une personne sont admises', () => {
    for (const agent of ['notification', 'onboarding']) {
      const reads = toolsOf(agent).filter((tool) => READ_PREFIX.test(tool));
      expect(
        reads.filter((tool) => !SINGLE_PERSON_READS.includes(tool)),
        agent,
      ).toEqual([]);
    }
  });
});
