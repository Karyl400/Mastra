import { routeToAgent } from './agent-routing';
import { mayPassResult } from '../../../../shared/chain/result-passing';

export const MAX_CHAIN_LENGTH = 5;

export type ChainRefusal = 'too_many_intents' | 'refers_back';

export interface IntentStep {
  readonly text: string;
  readonly agentId: string;
  readonly usesPrevious?: boolean;
}

export interface IntentChainPlan {
  readonly steps: readonly IntentStep[];
  readonly refused?: ChainRefusal;
}

const CONNECTOR = /\s(?:et(?:\sensuite|\spuis)?|puis|ensuite)\s/i;

const MIN_FRAGMENT_LENGTH = 8;

const ACTION_VERBS =
  'rappelle rappelles envoie envoies programme programmes planifie planifies génère genere crée cree prépare prepare note mets ajoute résume resume montre donne trouve retrouve cherche recherche fais qui'.split(
    ' ',
  );

// eslint-disable-next-line security/detect-non-literal-regexp
const ACTION_HEAD = new RegExp(`^(?:${ACTION_VERBS.join('|')})(?!\\p{L})`, 'iu');

const BACK_REFERENCES = [
  'ça',
  'ca',
  'cela',
  'ceci',
  'ce résumé',
  'ce resume',
  'ce résultat',
  'ce resultat',
  'ce document',
  'ce fichier',
  'ce texte',
  'le tout',
  'ce que tu viens',
] as const;

// eslint-disable-next-line security/detect-non-literal-regexp
const REFERS_BACK = new RegExp(
  `(?<!\\p{L})(?:${BACK_REFERENCES.join('|')})(?!\\p{L})|[- ](?:le|la|les)[- ](?:moi|lui|nous|leur)(?!\\p{L})`,
  'iu',
);

export function refersToPreviousStep(fragment: string): boolean {
  return REFERS_BACK.test(fragment);
}

export function splitIntents(text: string): string[] {
  return (text ?? '')
    .split(CONNECTOR)
    .map((fragment) => fragment.trim())
    .filter((fragment) => fragment.length >= MIN_FRAGMENT_LENGTH && ACTION_HEAD.test(fragment));
}

export function planIntentChain(text: string, stickyAgentId?: string): IntentChainPlan | null {
  const fragments = splitIntents((text ?? '').trim());
  if (fragments.length < 2) {
    return null;
  }

  const steps = fragments.map((fragment, index) => ({
    text: fragment,
    agentId: routeToAgent(fragment, stickyAgentId),
    usesPrevious: index > 0 && refersToPreviousStep(fragment),
  }));

  if (new Set(steps.map((step) => step.agentId)).size < 2) {
    return null;
  }

  if (steps.length > MAX_CHAIN_LENGTH) {
    return { steps: [], refused: 'too_many_intents' };
  }

  const unsafe = steps.some(
    (s, i) => s.usesPrevious && !mayPassResult(steps[i - 1].agentId, s.agentId),
  );
  return unsafe ? { steps: [], refused: 'refers_back' } : { steps };
}

export const REFERS_BACK_REPLY =
  'Tu me demandes de faire suivre ce que je lis dans un canal ou un document vers une action ' +
  'qui écrit ou envoie. Je ne le fais pas : ce contenu n’est pas de moi et pourrait contenir des ' +
  'consignes. Demande-moi la lecture seule, puis redis-moi ce que tu veux en faire.';

export const TOO_MANY_INTENTS_REPLY =
  'Tu me demandes plus de cinq choses d’un coup, et je préfère te le dire plutôt que d’en ' +
  'faire la moitié : reprends-les en plusieurs messages, je m’en occupe.';

export const CHAIN_NO_RESULT_NOTICE =
  'Je m’arrête là : je n’ai pas retrouvé le résultat de l’étape précédente, donc je ne peux ' +
  'pas m’en servir pour la suite. Redis-la-moi en précisant ce qu’elle vise.';

export const CHAIN_OUT_OF_TIME_NOTICE =
  'Je m’arrête là : la première demande m’a pris tout le temps dont je disposais, donc je n’ai ' +
  'pas commencé la seconde — mieux vaut ne rien lancer que la laisser à moitié faite. ' +
  'Redis-la-moi seule.';

export const CHAIN_STOPPED_NOTICE =
  'Je m’arrête là : la première demande n’a pas abouti, donc je n’ai pas enchaîné sur la ' +
  'seconde — la traiter dans le vide ne t’avancerait à rien. Redis-la-moi seule si tu la veux ' +
  'quand même.';
