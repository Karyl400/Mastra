export const RESEARCH_AGENT_ID = 'researchAgent';
export const WEB_SEARCH_TOOL_ID = 'searchWeb';
export const WEB_SEARCH_DAILY_LIMIT = 15;
export const WEB_RESULT_LIMIT = 5;

const ALLOWED_LEVELS: readonly string[] = ['full', 'recruiter'];

export function mayUseWebSearch(level: string | undefined): boolean {
  return level !== undefined && ALLOWED_LEVELS.includes(level);
}

export function assertOnlyResearchTools(toolNames: readonly string[]): void {
  const offenders = toolNames.filter((name) => name.trim() !== WEB_SEARCH_TOOL_ID);
  if (offenders.length === 0) {
    return;
  }
  throw new Error(
    `${RESEARCH_AGENT_ID} : outil(s) non autorisé(s) — ${offenders.join(', ')}. ` +
      `Cet agent lit le web, contenu NON FIABLE : seul ${WEB_SEARCH_TOOL_ID} peut lui être câblé. ` +
      'Tout autre outil formerait la triade données privées + contenu non fiable + sortie externe (PLAN-ARCHITECTURE.md §4.2).',
  );
}
