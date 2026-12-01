export const READER_ALLOWED_TOOLS: readonly string[] = ['readAttachment'];

export function findForbiddenReaderTools(toolNames: readonly string[]): string[] {
  return toolNames.filter((name) => !READER_ALLOWED_TOOLS.includes(name.trim()));
}

export function assertOnlyReaderTools(toolNames: readonly string[]): void {
  const offenders = findForbiddenReaderTools(toolNames);
  if (offenders.length === 0) {
    return;
  }

  throw new Error(
    `documentReaderAgent : outil(s) non autorisé(s) — ${offenders.join(', ')}. ` +
      `Cet agent lit un contenu NON FIABLE : seuls ${READER_ALLOWED_TOOLS.join(', ')} peuvent lui être câblés. ` +
      'Un outil de lecture agrégée, d’envoi, de génération ou d’écriture formerait la triade ' +
      'données privées + contenu non fiable + sortie externe (PLAN-ARCHITECTURE.md §4.2).',
  );
}
