import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { lookupPerson } from '../../../../shared/people-lookup';
import { NO_REQUESTER, refuse, requesterOf } from '../lib/requester';

export default defineTool({
  description:
    "Retrouve une personne de l'annuaire par son nom. Sur ambiguïté, ne rend aucun identifiant.",
  inputSchema: z.object({ name: z.string().min(1).max(80) }),
  execute: ({ name }, ctx) => {
    if (!requesterOf(ctx.session.auth.current?.principalId)) return refuse(NO_REQUESTER);
    const result = lookupPerson(name);
    if (!result.found)
      return { found: false, reason: result.reason, candidates: result.candidates };
    const { person } = result;
    return { found: true, name: `${person.firstName} ${person.lastName}`, title: person.title };
  },
});
