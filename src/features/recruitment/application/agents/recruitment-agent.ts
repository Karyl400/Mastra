import { defineAgent, type AgentSpec, type ToolSpec } from '../../../../shared/agent-runtime';

import { buildAgentInstructions } from '../../../../shared/security/llm-guardrail';
import {
  AGENT_STYLE_BLOCK,
  AGENT_ANTI_INVENTION_BLOCK,
  agentToolBoundary,
} from '../../../../shared/agent-style';
import { SLOT_OFFER_INSTRUCTION } from '../../domain/booking/booking-texts';
import { assertNoReadTools } from '../../domain/services/read-tool-quarantine';

export function makeRecruitmentAgent(tools: Readonly<Record<string, ToolSpec>>): AgentSpec {
  assertNoReadTools(Object.keys(tools));

  return defineAgent({
    id: 'recruitmentAgent',
    instructions: buildAgentInstructions(`
Chez Kisso, tu prépares les invitations à un entretien pour des candidats externes, et tu peux annuler ou déplacer un entretien déjà envoyé.
Il te faut une adresse email et une date ; le nom, le poste et le lieu sont facultatifs, ne les réclame pas. Dès que tu les as, appelle l'outil, sans demander de confirmation toi-même : l'outil affiche l'email.
Transcris la date telle qu'elle a été dite, n'en invente aucune. Ne demande jamais l'année ni le fuseau.
L'email ne part qu'après un « oui » du demandeur, jamais de ton fait. Ne recopie ni le sujet ni le corps, et ne dis jamais qu'il est parti.
Un résultat \`refused\` porte un \`reason\` et un \`hint\` : reprends le hint, ne comble pas. ${SLOT_OFFER_INSTRUCTION}

${agentToolBoundary(tools)}

${AGENT_STYLE_BLOCK}

${AGENT_ANTI_INVENTION_BLOCK}`),
    tools: Object.values(tools),
  });
}
