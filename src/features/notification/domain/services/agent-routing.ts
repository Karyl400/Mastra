import { AGENT_TOOLS, agentHasTool } from '../../../../shared/agent-capabilities';

const ESCAPE_INTENTS: ReadonlyArray<readonly [agentId: string, keywords: readonly string[]]> = [
  ['recruitmentAgent', ['candidat', 'candidate', 'recrutement', 'entretien']],
  ['notificationAgent', ['notification', 'rappel']],
  ['knowledgeAgent', ['conversation', 'historique']],
  [
    'onboardingOrchestrator',
    [
      'crée',
      'créer',
      'création',
      'cree',
      'creer',
      'enregistre',
      'retrouve',
      'recherche',
      'identifiant',
    ],
  ],
];

const ORCHESTRATOR_TOPICS = [
  'document',
  'pdf',
  'docx',
  'guide',
  'guideline',
  'tâche',
  'tache',
  'onboarding',
] as const;

const NOTIFICATION_TOPICS = ['email', 'message'] as const;

const KNOWLEDGE_TOPICS = ['résume', 'résumé', 'resume', 'resumé'] as const;

// eslint-disable-next-line security/detect-unsafe-regex
const CHANNEL_TOKEN_PATTERN = /<#[CG][A-Z0-9]{2,}(?:\|[^>]*)?>/i;

function asksForAScheduledReminder(lowerText: string): boolean {
  return REMINDER_ADDRESSEE.test(lowerText) && WHEN_MARKER.test(lowerText);
}

const APOS = "['’`´]";
const LB = '(?<![\\p{L}])';
const RB = '(?![\\p{L}])';

const INVITE_VERB = new RegExp(
  `${LB}(?:r?ajoute[rsz]?|invite[rsz]?|int[eè]gre[rsz]?|int[eé]grer|fais\\s+entrer)${RB}`,
  'u',
);

const CHANNEL_MENTION =
  /<#[CG][A-Z0-9]+|#[\w-]{2,}|(?<!\p{L})(?:canal|canaux|salon|channel)(?!\p{L})/iu;

function asksForAChannelInvite(lowerText: string): boolean {
  return INVITE_VERB.test(lowerText) && CHANNEL_MENTION.test(lowerText);
}

const REMINDER_ADDRESSEE = new RegExp(`${LB}rappelle[\\s-](?:moi|lui|nous|leur|les)${RB}`, 'iu');

const WHEN_WORDS = [
  'demain',
  'apres-demain',
  'après-demain',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
  'ce soir',
  'cet apres-midi',
  'cet après-midi',
  'la semaine prochaine',
  'le mois prochain',
] as const;

// eslint-disable-next-line security/detect-non-literal-regexp
const WHEN_MARKER = new RegExp(
  `${LB}(?:${WHEN_WORDS.join('|')}|dans \\d+|le \\d{1,2}|\\d{1,2}h|\\d{4}-\\d{2}-\\d{2})`,
  'iu',
);

const EXPERTISE_QUESTION_PATTERN = new RegExp(
  `${LB}qui\\s+(?:s${APOS}?\\s?occupe|g[eè]re|conna[iî]t|sait|ma[iî]trise|travaille|s${APOS}?y\\s+conna[iî]t)${RB}` +
    `|${LB}[aà]\\s+qui\\s+(?:je\\s+)?(?:m${APOS}?\\s?adresser|demandes?|demander|parler)${RB}`,
  'u',
);

const RECALL_QUESTION_PATTERN = new RegExp(
  `${LB}(?:qu${APOS}?est-ce\\s+qu|qu${APOS}?a-t-on|qu${APOS}?avons-nous|de\\s+quoi)${APOS}?\\s*` +
    `(?:\\S+\\s+){0,3}(?:d[eié]cid|convenu|dit|parl|discut)` +
    `|${LB}(?:ce\\s+)?qui\\s+(?:a|ont)\\s+[ée]t[ée]\\s+(?:d[eié]cid|convenu|dit|[ée]voqu)`,
  'u',
);

const CHANNEL_PLURAL = '(?:canaux|channels|salons)';

const CHANNEL_LISTING_PATTERN = new RegExp(
  `${LB}(?:liste|lister|listes|affiche|montre|donne|dis)[\\s-]{1,3}(?:(?:moi|nous)[\\s-]{1,3})?(?:\\S+\\s+){0,3}${CHANNEL_PLURAL}${RB}` +
    `|${LB}quels?\\s+(?:sont\\s+)?(?:les\\s+|mes\\s+|tous\\s+les\\s+)?${CHANNEL_PLURAL}${RB}` +
    `|${LB}combien\\s+de\\s+${CHANNEL_PLURAL}${RB}` +
    `|${LB}${CHANNEL_PLURAL}\\s+(?:auxquel(?:le)?s?|dont|o[uù])\\s+(?:je|j${APOS}|tu|on)`,
  'u',
);

const TOPIC_BANDS: ReadonlyArray<{
  readonly agentId: string;
  readonly keywords: readonly string[];
  readonly pattern?: RegExp;
  readonly requiredTool: string;
  readonly overridesSticky: boolean;
}> = [
  {
    agentId: 'onboardingOrchestrator',
    keywords: ORCHESTRATOR_TOPICS,
    requiredTool: 'generateDocument',
    overridesSticky: true,
  },
  {
    agentId: 'notificationAgent',
    keywords: NOTIFICATION_TOPICS,
    requiredTool: 'sendNotification',
    overridesSticky: false,
  },
  {
    agentId: 'knowledgeAgent',
    keywords: KNOWLEDGE_TOPICS,
    requiredTool: 'getChannelHistory',
    pattern: CHANNEL_TOKEN_PATTERN,
    overridesSticky: true,
  },
  {
    agentId: 'knowledgeAgent',
    keywords: ['expert', 'spécialiste', 'specialiste', 'compétence', 'competence'],
    requiredTool: 'findExpertise',
    pattern: EXPERTISE_QUESTION_PATTERN,
    overridesSticky: true,
  },
  {
    agentId: 'knowledgeAgent',
    keywords: [],
    requiredTool: 'listChannels',
    pattern: CHANNEL_LISTING_PATTERN,
    overridesSticky: true,
  },
  {
    agentId: 'knowledgeAgent',
    keywords: [],
    requiredTool: 'searchKnowledge',
    pattern: RECALL_QUESTION_PATTERN,
    overridesSticky: true,
  },
];

const VERB_STEM_KEYWORDS: ReadonlySet<string> = new Set([
  'crée',
  'cree',
  'enregistre',
  'retrouve',
  'recherche',
]);

const VERB_SUFFIX_PATTERN = '(?:s|r|z|nt)?';

export const DEFAULT_AGENT_ID = 'onboardingOrchestrator';

export const KNOWN_AGENT_IDS: ReadonlySet<string> = new Set(Object.keys(AGENT_TOOLS));

export function matchesKeyword(lowerText: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const suffix = VERB_STEM_KEYWORDS.has(keyword) ? VERB_SUFFIX_PATTERN : 's?';
  // eslint-disable-next-line security/detect-non-literal-regexp
  const pattern = new RegExp(`(?<![\\p{L}])${escaped}${suffix}(?![\\p{L}])`, 'u');
  return pattern.test(lowerText);
}

export type RouteTier =
  | 'reminder'
  | 'escape'
  | 'channel_invite'
  | 'structural'
  | 'sticky'
  | 'sticky_overridden'
  | 'topic'
  | 'default';

export interface RouteExplanation {
  readonly agentId: string;
  readonly tier: RouteTier;
  readonly requiredTool: string | null;
}

type TopicBand = (typeof TOPIC_BANDS)[number];

function matchesAnyKeyword(lowerText: string, keywords: readonly string[]): boolean {
  return keywords.some((keyword) => matchesKeyword(lowerText, keyword));
}

function findEscape(lowerText: string): RouteExplanation | undefined {
  for (const [agentId, keywords] of ESCAPE_INTENTS) {
    if (matchesAnyKeyword(lowerText, keywords)) {
      return { agentId, tier: 'escape', requiredTool: null };
    }
  }
  return undefined;
}

function findTopic(lowerText: string): TopicBand | undefined {
  const structural = CHANNEL_TOKEN_PATTERN.test(lowerText)
    ? TOPIC_BANDS.find((band) => band.pattern === CHANNEL_TOKEN_PATTERN)
    : undefined;
  if (structural) {
    return structural;
  }
  return TOPIC_BANDS.find(
    (band) =>
      matchesAnyKeyword(lowerText, band.keywords) || (band.pattern?.test(lowerText) ?? false),
  );
}

function routeFromSticky(
  stickyAgentId: string,
  topic: TopicBand | undefined,
): RouteExplanation | undefined {
  if (!KNOWN_AGENT_IDS.has(stickyAgentId)) {
    return undefined;
  }
  if (topic === undefined) {
    return { agentId: stickyAgentId, tier: 'sticky', requiredTool: null };
  }
  const carries = agentHasTool(stickyAgentId, topic.requiredTool);
  if (carries || !topic.overridesSticky) {
    return {
      agentId: stickyAgentId,
      tier: 'sticky',
      requiredTool: carries ? topic.requiredTool : null,
    };
  }
  return { agentId: topic.agentId, tier: 'sticky_overridden', requiredTool: topic.requiredTool };
}

function routeFromTopic(topic: TopicBand, lowerText: string): RouteExplanation {
  return {
    agentId: topic.agentId,
    tier: CHANNEL_TOKEN_PATTERN.test(lowerText) ? 'structural' : 'topic',
    requiredTool: topic.requiredTool,
  };
}

export function explainRoute(text: string, stickyAgentId?: string): RouteExplanation {
  const lowerText = (text ?? '').toLowerCase();

  if (asksForAScheduledReminder(lowerText)) {
    return { agentId: 'notificationAgent', tier: 'reminder', requiredTool: 'scheduleReminder' };
  }

  const escape = findEscape(lowerText);
  if (escape) {
    return escape;
  }

  if (asksForAChannelInvite(lowerText)) {
    return {
      agentId: 'onboardingOrchestrator',
      tier: 'channel_invite',
      requiredTool: 'inviteToChannel',
    };
  }

  const topic = findTopic(lowerText);

  const sticky = stickyAgentId ? routeFromSticky(stickyAgentId, topic) : undefined;
  if (sticky) {
    return sticky;
  }

  if (topic) {
    return routeFromTopic(topic, lowerText);
  }

  return { agentId: DEFAULT_AGENT_ID, tier: 'default', requiredTool: null };
}

export function routeToAgent(text: string, stickyAgentId?: string): string {
  return explainRoute(text, stickyAgentId).agentId;
}
