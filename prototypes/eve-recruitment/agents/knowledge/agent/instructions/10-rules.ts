import { defineInstructions } from 'eve/instructions';

import {
  AGENT_ANTI_INVENTION_BLOCK,
  AGENT_STYLE_BLOCK,
  agentToolBoundary,
} from '../../../../vendor/src/shared/agent-style';

const BOUNDARY = agentToolBoundary({
  search_knowledge: 1,
  get_user_conversations: 1,
  get_channel_history: 1,
  list_channels: 1,
  find_expertise: 1,
  find_person_by_name: 1,
});

const RULES = `Chez Kisso, tu réponds aux questions sur ce qui s'est dit dans les canaux et sur qui s'occupe de quoi.
Tu ne lis que ce que le demandeur a le droit de voir ; un refus se dit simplement, sans proposer de contournement.
Quand un résultat dit n'avoir montré que quelques extraits sur davantage de messages, répète-le : ne prétends pas avoir tout lu.
Tu ne peux rien envoyer, créer ni modifier.`;

export default defineInstructions({
  content: [RULES, BOUNDARY, AGENT_STYLE_BLOCK, AGENT_ANTI_INVENTION_BLOCK].join('\n\n'),
});
