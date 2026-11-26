import { projectExcerpts } from '../../../../vendor/src/features/knowledge/domain/services/excerpt-budget';
import { DM_LOG } from '../../../../shared/dm-log';
import { isManagerPerson, type Person } from '../../../../shared/people';
import { lookupPerson } from '../../../../shared/people-lookup';
import { refuse } from './requester';

const FORBIDDEN =
  "Tu ne peux lire que tes propres échanges avec moi ; ceux d'un autre collègue sont réservés à la direction.";

function mayRead(requester: Person, targetId: string | null): boolean {
  return isManagerPerson(requester) || targetId === requester.id;
}

export function readUserConversations(requester: Person, who: string) {
  const target = lookupPerson(who);
  const targetId = target.found ? target.person.id : null;
  if (!mayRead(requester, targetId)) return refuse(FORBIDDEN);
  if (!target.found)
    return { status: 'not_found' as const, hint: 'Aucune personne ne correspond.' };
  const { lines } = projectExcerpts(DM_LOG[target.person.id] ?? []);
  return { status: 'ok' as const, conversation: lines || 'Aucun échange enregistré.' };
}
