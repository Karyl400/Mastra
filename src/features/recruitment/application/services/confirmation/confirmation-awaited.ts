import { writeConfirmationPosted } from '../../../../../shared/interview/confirmation-posted';

export const AWAITING_INVITE_HINT =
  "L'email complet et la question sont DÉJÀ sous les yeux de la personne. Réponds EXACTEMENT : « Dis-moi « oui » ou « non ». » Rien d'autre — ne répète pas l'email, ne le résume pas, et ne dis jamais qu'il est envoyé.";

export function confirmationAwaited<T extends object>(requestContext: unknown, result: T) {
  writeConfirmationPosted(requestContext);
  return { status: 'awaiting_confirmation' as const, hint: AWAITING_INVITE_HINT, ...result };
}
