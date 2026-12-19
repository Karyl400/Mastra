import { frenchFullLabel } from '../../../../shared/french-datetime';
import { INTERVIEW_TIMEZONE } from '../value-objects/interview-schedule';

export function slotLabel(at: Date): string {
  return frenchFullLabel(at, INTERVIEW_TIMEZONE);
}

export function offerPostedText(input: {
  slots: readonly Date[];
  links: readonly string[];
  expiresAt: Date;
}): string {
  const plural = input.links.length > 1;
  const what = plural ? `${input.links.length} liens` : 'le lien';
  const who = plural ? 'chacun pour un seul candidat' : 'pour un seul candidat';
  const valid = plural ? 'valables' : 'valable';
  return [
    `Voici ${what} de réservation, ${who}, ${valid} jusqu'au ${slotLabel(input.expiresAt)}.`,
    'Premier arrivé, premier servi : un créneau pris disparaît pour les autres.',
    'Créneaux proposés :',
    ...input.slots.map((at) => `• ${slotLabel(at)}`),
    '',
    ...input.links.map((link, index) => (plural ? `${index + 1}. ${link}` : link)),
    '',
    "Transmets chaque lien à la bonne personne. Je te préviens ici dès qu'un créneau est réservé.",
  ].join('\n');
}

export function bookedNoticeText(input: {
  name: string;
  email: string;
  at: Date;
  position: string | null;
}): string {
  const role = input.position ? ` pour le poste de ${input.position}` : '';
  return `${input.name} (${input.email}) vient de réserver ${slotLabel(input.at)}${role}. L'entretien est enregistré, le rappel est activé.`;
}

export const SLOT_OFFER_INSTRUCTION =
  "Pour laisser des candidats choisir leur créneau, appelle offerInterviewSlots avec les créneaux dits (un lien par candidat) : l'outil affiche les liens, ne les recopie pas.";
