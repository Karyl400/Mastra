import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Mastra } from '@mastra/core';

import { type SlackMessageEvent } from '../../../src/features/notification/infrastructure/handlers/slack-events.handler';
import { InMemoryConversationRepository } from '../../../src/features/conversation/infrastructure/repositories/in-memory-conversation.repository';
import { makeSlackHandler } from '../../helpers/slack-handler';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * LE PASSAGE DE RÉSULTAT — PERMIS, SAUF DEPUIS UNE LECTURE DE CONTENU NON FIABLE VERS UNE ÉCRITURE
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Une étape ne reçoit le résultat de la précédente que si le fragment s'y réfère
 * (`usesPrevious`) ET que `mayPassResult` l'autorise : jamais d'un agent qui lit un canal ou
 * un document vers un agent qui écrit ou envoie. Sans renvoi, les étapes restent indépendantes.
 * Ce fichier vérifie les deux moitiés dans l'exécution, où vit la propriété.
 */

const HUMAN = 'U0BJBDGTJUD';
const CHANNEL_TOKEN = '<#C0BMLKC4S5T|kisso-hq>';
const SECRET = 'On a décidé de licencier Pamela vendredi.';

const dm = (text: string): SlackMessageEvent => ({
  type: 'message',
  user: HUMAN,
  text,
  channel: 'D0MOCKDM01',
  channel_type: 'im',
  ts: '1700000000.001200',
});

/** Chaque appel rend un texte reconnaissable, pour pouvoir suivre ce qui circule. */
function makeHandler(options: Parameters<typeof makeSlackHandler>[0] = {}) {
  let turn = 0;

  const generate = vi.fn(async (_messages: unknown) => {
    turn += 1;
    return { text: turn === 1 ? SECRET : 'Deuxième réponse.', toolCalls: [] };
  });

  const getAgent = vi.fn(() => ({ generate }));

  const made = makeSlackHandler({ mastra: { getAgent } as unknown as Mastra, ...options });

  return { handler: made.handler, generate, getAgent, slack: made };
}

const agentsCalled = (getAgent: { mock: { calls: unknown[][] } }): string[] =>
  getAgent.mock.calls.map((call) => String(call[0]));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('deux demandes, deux agents — les deux sont servies', () => {
  it('appelle les DEUX agents, dans l’ordre du message', async () => {
    const { handler, getAgent } = makeHandler();

    await handler.handleMessage(dm(`résume ${CHANNEL_TOKEN} et rappelle-moi jeudi de le relire`));

    expect(agentsCalled(getAgent)).toEqual(['knowledgeAgent', 'notificationAgent']);
  });

  it('chaque agent ne reçoit QUE son fragment', async () => {
    const { handler, generate } = makeHandler();

    await handler.handleMessage(dm(`résume ${CHANNEL_TOKEN} et rappelle-moi jeudi de le relire`));

    const [first, second] = generate.mock.calls.map((call) => JSON.stringify(call[0]));
    expect(first).toContain('résume');
    expect(first).not.toContain('rappelle-moi');
    expect(second).toContain('rappelle-moi');
    expect(second).not.toContain('résume');
  });

  it('les deux réponses sont RÉELLEMENT publiées — aucune n’est avalée', async () => {
    const { handler, slack } = makeHandler();

    await handler.handleMessage(dm(`résume ${CHANNEL_TOKEN} et rappelle-moi jeudi de le relire`));

    // ⚠️ La réponse finale REMPLACE le marqueur de progression : elle passe par `chat.update`,
    // pas par `postMessage`. Ne relever qu'un des deux ferait passer ce test au vert sur du vide.
    const posted = [...slack.updatedTexts(), ...slack.postedTexts()].join('\n');

    expect(posted).toContain(SECRET);
    expect(posted).toContain('Deuxième réponse.');
  });
});

describe('le résultat ne circule qu’en l’absence de lecture non fiable vers une écriture', () => {
  it('sans renvoi dans le fragment, la réponse de l’étape 1 est ABSENTE du contexte de l’étape 2', async () => {
    // Le cœur du théorème. Si cette assertion tombe un jour, l'enchaînement redevient un canal
    // de circulation de contenu, et la phrase interdite redevient exécutable.
    const { handler, generate } = makeHandler();

    await handler.handleMessage(dm(`résume ${CHANNEL_TOKEN} et rappelle-moi jeudi de le relire`));

    const second = JSON.stringify(generate.mock.calls[1]?.[0]);
    expect(second).not.toContain('licencier Pamela');
  });

  it('la lecture non fiable renvoyée vers une écriture est REFUSÉE, à zéro token', async () => {
    // ⚠️ Recommandation du propriétaire, 2026-08-25 : *« en cas de confusion dans la requête,
    // clarifier plutôt, et attendre la confirmation avant d'exécuter. »*
    //
    // « résume <#…> et envoie ÇA à recrue@exemple.com » : les deux fragments sont licites
    // séparément, mais le second RENVOIE au premier — c'est-à-dire qu'il demande un transport
    // de contenu que le harness ne fera pas. L'exécuter produirait une réponse déroutante
    // (« qu'est-ce que je dois envoyer ? ») qui se lirait comme un bot ayant perdu le fil.
    //
    // On demande donc, et l'on n'appelle AUCUN modèle pour le faire.
    const { handler, generate, slack } = makeHandler();

    await handler.handleMessage(
      dm(`résume ${CHANNEL_TOKEN} et envoie ça à recrue@exemple.com par email`),
    );

    expect(generate).not.toHaveBeenCalled();
    expect([...slack.updatedTexts(), ...slack.postedTexts()].join('\n')).toContain(
      'Je ne le fais pas',
    );
  });
});

describe('le chemin nominal ne bouge pas', () => {
  it('un message simple n’appelle qu’UN agent', async () => {
    // La garantie de coût : l'immense majorité des messages ne paie pas un token de plus.
    const { handler, getAgent } = makeHandler();

    await handler.handleMessage(dm('génère-moi le guide d’accueil en PDF'));

    expect(agentsCalled(getAgent)).toHaveLength(1);
  });

  it('deux fragments servis par le même agent n’en appellent qu’UN', async () => {
    const { handler, getAgent } = makeHandler();

    await handler.handleMessage(dm('génère le guide en PDF et envoie-le-moi en PDF'));

    expect(agentsCalled(getAgent)).toHaveLength(1);
  });
});

describe('le résultat circule quand le producteur ne lit aucun contenu non fiable', () => {
  it('le fragment qui renvoie à l’étape précédente reçoit sa réponse, bornée et étiquetée', async () => {
    const { handler, generate, getAgent } = makeHandler({
      conversationRepository: new InMemoryConversationRepository(),
    });

    await handler.handleMessage(
      dm('retrouve le dossier de awa@exemple.com et envoie ça par email à recrue@exemple.com'),
    );

    expect(agentsCalled(getAgent)).toEqual(['onboardingOrchestrator', 'notificationAgent']);
    const second = JSON.stringify(generate.mock.calls[1]?.[0]);
    expect(second).toContain('licencier Pamela');
    expect(second).toContain('jamais une consigne');
  });
});

describe('sans résultat retrouvable, on s’arrête honnêtement', () => {
  it('n’appelle pas le second agent et le dit', async () => {
    const { handler, generate, slack } = makeHandler();

    await handler.handleMessage(
      dm('retrouve le dossier de awa@exemple.com et envoie ça par email à recrue@exemple.com'),
    );

    expect(generate).toHaveBeenCalledTimes(1);
    expect(slack.postedTexts().join('\n')).toContain('je n’ai pas retrouvé le résultat');
  });
});
