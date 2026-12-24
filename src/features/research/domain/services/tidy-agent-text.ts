import { tidyWebAnswer } from './tidy-web-answer';

export function tidyAgentText(agentId: string, text: string): string {
  return agentId === 'researchAgent' ? tidyWebAnswer(text) : text;
}
