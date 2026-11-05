import { logger } from '../../../../shared/logger';
import { factCheckEmails } from '../../domain/services/email-fact-check';

export interface EvidenceSources {
  readonly userText: string;
  readonly history: readonly { readonly content: string }[];
  readonly identityEmail: string | null;
  readonly pinnedFacts: unknown;
}

export function answerEvidence(response: unknown, sources: EvidenceSources): string | null {
  const trace = response as { steps?: unknown; toolResults?: unknown } | undefined;
  if (trace?.steps === undefined && trace?.toolResults === undefined) {
    return null;
  }

  let toolTrace: string;
  try {
    toolTrace = JSON.stringify([trace.steps ?? null, trace.toolResults ?? null]);
  } catch {
    return null;
  }

  return [
    toolTrace,
    sources.userText,
    ...sources.history.map((turn) => turn.content),
    sources.identityEmail ?? '',
    JSON.stringify(sources.pinnedFacts ?? null),
  ].join('\n');
}

export function checkAnswerFacts(
  answer: string,
  evidence: string | null,
  context: { agentId: string; channel: string },
): string {
  const checked = factCheckEmails(answer, evidence);

  if (checked.unsupported.length > 0 || checked.malformed > 0) {
    logger.error('Contrôle factuel — adresse non appuyée par une donnée, retirée de la réponse', {
      ...context,
      unsupported: checked.unsupported.length,
      unsupportedDomains: checked.unsupported.map((address) => address.split('@')[1] ?? ''),
      malformed: checked.malformed,
      evidenceReadable: evidence !== null,
    });
  }

  return checked.text;
}
