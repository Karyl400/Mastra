export type Agent = 'knowledge' | 'notification' | 'onboarding' | 'recruitment';
export type Plan = 'single' | 'read_first_then_human_confirms' | 'one_at_a_time';

export interface Detection {
  readonly agents: readonly Agent[];
  readonly plan: Plan;
  readonly clauseCount: number;
}

const KNOWLEDGE: readonly RegExp[] = [
  /\bresum/,
  /\bsynthes/,
  /\brecapitul/,
  /\bs'est[- ](?:il )?(?:dit|passe)/,
  /\bqu'a(?:-t-on| t on|vons-nous) decide/,
  /\bqu'a (?:dit|ecrit)\b/,
  /\bce qu'?\w* ?a (?:dit|ecrit)\b/,
  /\bfais(?:-moi)? le (?:point|tour)\b/,
  /\bregarde ce qui\b/,
  /\blis le canal\b/,
  /\bquels? blocages?\b/,
  /\bqui (?:s'occupe|connait|gere|maitrise)\b/,
  /\bcherche ce qu/,
  /\bdecisions? sur\b/,
];
const NOTIFY_STRONG: readonly RegExp[] = [
  /\bprevien/,
  /\binforme/,
  /\bnotifie/,
  /\btransmets\b|\btransmettre\b|\bfais(?:-le| le)? suivre\b|\bfais-le suivre\b/,
  /\bcontacte/,
  /\bau courant\b/,
  /\brappel/,
  /\brelance/,
  /\bdis a\b/,
];
const NOTIFY_WEAK: readonly RegExp[] = [
  /\benvoie/,
  /\benvoyer\b/,
  /\becris(?:-lui|-leur)?\b(?: a)?/,
  /\becrire a\b/,
];
const SEND_TO_SELF = /\benvoie(?:r)?-moi\b/;
const DOCUMENT: readonly RegExp[] = [
  /\b(?:genere|generer|redige|rediger|prepare|preparer|fais(?:-moi)?|sors?)\b[^.?!;]*\b(?:guide|lettre|attestation|certificat)\b/,
  /\b(?:guide|lettre de bienvenue)\b/,
];
const ADMIN: readonly RegExp[] = [
  /\bmarque\b[^.?!;]*\bparcours\b/,
  /\bmets? a jour mon avancement\b/,
  /\bcree(?:r)? (?:la fiche|le profil)\b/,
  /\binvite(?:r|z)?\b[^.?!;]*\bdans\b/,
  /\bretrouve le dossier\b/,
  /\bla fiche de\b/,
];
const RECRUITMENT: readonly RegExp[] = [/\bconvoque/, /\bentretien/, /\bcandidat/];

export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[’‘]/g, "'");
}

const hits = (text: string, patterns: readonly RegExp[]): boolean =>
  patterns.some((p) => p.test(text));

function notificationApplies(text: string, others: ReadonlySet<Agent>): boolean {
  if (hits(text, NOTIFY_STRONG)) return true;
  if (!hits(text, NOTIFY_WEAK)) return false;
  if (others.has('recruitment')) return false;
  const onlyToSelf = SEND_TO_SELF.test(text) && !/\benvoie(?:-le|-la|-lui)? a\b|\becris/.test(text);
  return !(onlyToSelf && others.has('onboarding'));
}

function clausesOf(text: string): string[] {
  return text.split(/\bet\b|\bpuis\b|\bensuite\b|\bapres quoi\b|[,;.?!]/).filter((c) => c.trim());
}

export function detect(raw: string): Detection {
  const text = fold(raw);
  const base = new Set<Agent>();
  if (hits(text, KNOWLEDGE)) base.add('knowledge');
  if (hits(text, DOCUMENT) || hits(text, ADMIN)) base.add('onboarding');
  if (hits(text, RECRUITMENT)) base.add('recruitment');
  const agents = new Set(base);
  if (notificationApplies(text, base)) agents.add('notification');
  const list = [...agents];
  const plan: Plan =
    list.length < 2
      ? 'single'
      : agents.has('knowledge')
        ? 'read_first_then_human_confirms'
        : 'one_at_a_time';
  return { agents: list, plan, clauseCount: clausesOf(text).length };
}
