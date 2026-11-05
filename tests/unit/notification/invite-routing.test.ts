import { describe, it, expect } from 'vitest';

import { routeToAgent } from '../../../src/features/notification/domain/services/agent-routing';
import { agentHasTool } from '../../../src/shared/agent-capabilities';

describe('« ajoute X à #canal » arrive chez l’agent qui porte inviteToChannel', () => {
  const invites = [
    'Ajoute Alvira au canal #engineering-chat',
    'ajoute Ridwane à <#C0BP3RCLLA1|engineering-chat>',
    'Invite Mistourath dans le salon kisso-hq',
    'tu peux intégrer Alvira au channel random ?',
  ];

  it.each(invites)('%s', (text) => {
    expect(routeToAgent(text)).toBe('onboardingOrchestrator');
    expect(routeToAgent(text, 'knowledgeAgent')).toBe('onboardingOrchestrator');
  });

  it('l’agent visé porte bien l’outil, et l’agent qui LIT les canaux ne le porte pas (§4.2)', () => {
    expect(agentHasTool('onboardingOrchestrator', 'inviteToChannel')).toBe(true);
    expect(agentHasTool('knowledgeAgent', 'inviteToChannel')).toBe(false);
  });

  it('« ajoute » sans canal ne déclenche rien — le motif du 2026-08-11 reste écarté', () => {
    expect(routeToAgent('ajoute une question à choix multiple', 'notificationAgent')).toBe(
      'notificationAgent',
    );
  });

  it('un résumé de canal reste chez knowledgeAgent', () => {
    expect(routeToAgent('Résume <#C0BP3RCLLA1|engineering-chat>')).toBe('knowledgeAgent');
  });
});
