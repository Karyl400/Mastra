import { readConfirmationPosted } from '../../../../../shared/interview/confirmation-posted';
import { tidyAgentText } from '../../../../research/domain/services/tidy-agent-text';
import { answerEvidence, checkAnswerFacts, type EvidenceSources } from '../answer-fact-check';

export function settledAnswer(requestContext: unknown, answer: string): string {
  return readConfirmationPosted(requestContext) ?? answer;
}

export function finalAnswer(
  run: {
    requestContext: unknown;
    response: { traceEvidence: string | null };
    evidence: EvidenceSources;
  },
  text: string,
  where: { agentId: string; channel: string },
): string {
  const proof = answerEvidence(run.response.traceEvidence, run.evidence);
  return settledAnswer(
    run.requestContext,
    checkAnswerFacts(tidyAgentText(where.agentId, text), proof, where),
  );
}
