import type { MissionStatus } from '../entities/mission';
import type { MissionRefusal } from './mission-policy';

export const STATUS_LABELS: Readonly<Record<MissionStatus, string>> = {
  queued: 'en attente',
  running: 'en cours',
  succeeded: 'terminée',
  failed: 'échouée',
  cancelled: 'annulée',
};

export const REFUSAL_HINTS: Readonly<
  Record<MissionRefusal | 'not_allowed' | 'no_requester', string>
> = {
  empty_goal: 'Demande à la personne ce qu’elle veut que tu fasses en arrière-plan.',
  goal_too_long: 'L’objectif est trop long : demande-lui de le résumer en quelques phrases.',
  daily_limit: 'Elle a atteint sa limite de missions du jour. Elle pourra en relancer une demain.',
  already_active: 'Elle a déjà une mission en cours. Elle peut demander son état ou l’annuler.',
  not_allowed: 'Les missions en arrière-plan ne sont pas ouvertes à ce compte.',
  no_requester:
    'Aucun demandeur n’est identifié : dis simplement que tu ne peux pas lancer de mission ici.',
};

export function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
