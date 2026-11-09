import { describe, it, expect } from 'vitest';

import {
  explainRoute,
  routeToAgent,
} from '../../../src/features/notification/domain/services/agent-routing';

describe('explainRoute', () => {
  it.each([
    ['rappelle-moi jeudi de relire le guide', undefined, 'reminder', 'notificationAgent'],
    ['un email pour le candidat jean', undefined, 'escape', 'recruitmentAgent'],
    ['génère le guide en PDF', undefined, 'topic', 'onboardingOrchestrator'],
    ['résume <#C0BMLKC4S5T|kisso-hq>', undefined, 'structural', 'knowledgeAgent'],
    ['et pour la suite ?', 'notificationAgent', 'sticky', 'notificationAgent'],
    ['génère le guide en PDF', 'notificationAgent', 'sticky_overridden', 'onboardingOrchestrator'],
    ['bonjour tout le monde', undefined, 'default', 'onboardingOrchestrator'],
  ])('« %s » (collant %s) → palier %s, agent %s', (text, sticky, tier, agentId) => {
    const route = explainRoute(text, sticky);
    expect(route.tier).toBe(tier);
    expect(route.agentId).toBe(agentId);
  });

  it('nomme l’outil exigé par la bande, et rien sur le défaut', () => {
    expect(explainRoute('génère le guide en PDF').requiredTool).toBe('generateDocument');
    expect(explainRoute('bonjour tout le monde').requiredTool).toBeNull();
  });

  it('le palier structural exige le jeton de canal dans le texte', () => {
    const keywordOnly = explainRoute('résume ce qui s’est dit hier');
    expect(keywordOnly.agentId).toBe('knowledgeAgent');
    expect(keywordOnly.tier).toBe('topic');
    expect(explainRoute('résume <#C0BMLKC4S5T|kisso-hq>').tier).toBe('structural');
  });

  it('une invitation à un canal porte inviteToChannel', () => {
    const route = explainRoute('ajoute Ridwane à <#C0BP3RCLLA1|engineering-chat>');
    expect(route.tier).toBe('channel_invite');
    expect(route.requiredTool).toBe('inviteToChannel');
  });

  it('un rappel programmé porte scheduleReminder', () => {
    expect(explainRoute('rappelle-moi jeudi de relire le guide').requiredTool).toBe(
      'scheduleReminder',
    );
  });

  it('le collant ne revendique un outil que s’il le porte', () => {
    const route = explainRoute('envoie-le par email', 'onboardingOrchestrator');
    expect(route.tier).toBe('sticky');
    expect(route.requiredTool).toBeNull();
  });

  it('routeToAgent ≡ explainRoute().agentId sur tout un corpus', () => {
    const corpus = [
      'génère le guide en PDF',
      'résume <#C0BMLKC4S5T|kisso-hq>',
      'qui s’occupe du backend ?',
      'crée un profil pour Awa',
      'rappelle-moi lundi',
      'invite Awa dans #random',
      'merci',
      'envoie un message à Karyl',
      'entretien avec jean@exemple.com',
      'quels canaux existent ?',
    ];
    for (const sticky of [undefined, 'notificationAgent', 'knowledgeAgent', 'inconnu']) {
      for (const text of corpus) {
        expect(routeToAgent(text, sticky)).toBe(explainRoute(text, sticky).agentId);
      }
    }
  });
});
