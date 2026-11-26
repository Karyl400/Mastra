import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { assertNoOutboundTools } from '../../../vendor/src/features/knowledge/domain/services/outbound-tool-quarantine';
import { requesterFor } from '../../../shared/people';
import { lookupPerson } from '../../../shared/people-lookup';
import { listMyChannels, readChannel } from '../agent/lib/channel-reads';
import { searchKnowledge } from '../agent/lib/knowledge-search';
import { readUserConversations } from '../agent/lib/memory-reads';

const manager = requesterFor('proto-manager')!;
const employee = requesterFor('proto-employee')!;
const TOOLS = new URL('../agent/tools', import.meta.url);
const toolNames = readdirSync(TOOLS).map((file) => file.replace(/\.ts$/, ''));

describe("configuration de l'agent de connaissance", () => {
  it('désactive les outils par défaut', () => {
    const source = readFileSync(new URL('../agent/agent.ts', import.meta.url), 'utf8');
    expect(source).toContain('defaultTools: false');
  });

  it('ne porte que six outils de lecture', () => {
    expect(toolNames.sort()).toEqual([
      'find_expertise',
      'find_person_by_name',
      'get_channel_history',
      'get_user_conversations',
      'list_channels',
      'search_knowledge',
    ]);
  });

  it("n'a aucun outil sortant (quarantaine)", () => {
    expect(() => assertNoOutboundTools(toolNames)).not.toThrow();
  });
});

describe('canaux', () => {
  it('ne liste que les canaux dont on est membre', () => {
    expect(listMyChannels(employee).channels).not.toContain('management');
    expect(listMyChannels(manager).channels).toContain('management');
  });

  it("rend le même verdict pour un canal privé et un canal qui n'existe pas", () => {
    const hidden = readChannel(employee, 'management');
    const missing = readChannel(employee, 'inconnu');
    expect(hidden).toEqual(missing);
  });

  it('lit un canal dont on est membre', () => {
    const result = readChannel(employee, 'engineering');
    expect(result.status).toBe('ok');
  });
});

describe('annuaire', () => {
  it('ne rend aucun identifiant quand le nom est ambigu', () => {
    const result = lookupPerson('Dayo');
    expect(result).toMatchObject({ found: false, reason: 'ambiguous' });
    expect(JSON.stringify(result)).not.toContain('emp-');
  });
});

describe('échanges avec l’assistant', () => {
  it('laisse chacun lire les siens', () => {
    expect(readUserConversations(employee, 'Bola').status).toBe('ok');
  });

  it('refuse à un employé les échanges des autres, connus ou non', () => {
    const known = readUserConversations(employee, 'Chidi');
    const unknown = readUserConversations(employee, 'Personne Inconnue');
    expect(known).toEqual(unknown);
    expect(known.status).toBe('refused');
  });

  it('laisse le manager lire ceux des autres', () => {
    expect(readUserConversations(manager, 'Chidi').status).toBe('ok');
  });
});

describe('recherche', () => {
  it('ne trouve pas un message dans un canal fermé au demandeur', () => {
    expect(searchKnowledge(employee, 'budget recrutement').status).toBe('nothing_known');
  });

  it('le trouve pour qui est membre', () => {
    expect(searchKnowledge(manager, 'budget recrutement').status).toBe('ok');
  });
});
