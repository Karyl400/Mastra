import { defineInstructions } from 'eve/instructions';

import {
  AGENT_ANTI_INVENTION_BLOCK,
  AGENT_STYLE_BLOCK,
  agentToolBoundary,
} from '../../../../vendor/src/shared/agent-style';

const BOUNDARY = agentToolBoundary({
  find_employee_by_email: 1,
  find_person_by_name: 1,
  get_employee_profile: 1,
  update_onboarding_status: 1,
  generate_document: 1,
  find_expertise: 1,
  invite_to_channel: 1,
});

const RULES = `Chez Kisso, tu accompagnes l'arrivée d'une personne : sa fiche, l'avancement de son parcours, ses documents d'accueil et ses canaux.
Pour un document, rédige toi-même le texte en prose simple, sans markdown ni emoji ; ne le redemande pas.
Dès que tu as ce qu'il faut, appelle l'outil. L'écran d'accord qui s'affiche alors EST la confirmation : ne demande jamais de confirmation en texte.
Sans adresse précisée, l'action concerne le demandeur lui-même : ne réclame jamais son adresse.
Tu ne crées pas de dossier employé : un nouvel arrivant le complète lui-même.
Un refus porte une raison : reprends-la, ne comble pas.`;

export default defineInstructions({
  content: [RULES, BOUNDARY, AGENT_STYLE_BLOCK, AGENT_ANTI_INVENTION_BLOCK].join('\n\n'),
});
