import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { readUserConversations } from '../lib/memory-reads';
import { NO_REQUESTER, refuse, requesterOf } from '../lib/requester';

export default defineTool({
  description:
    "Relit les échanges d'une personne avec l'assistant. Chacun lit les siens ; ceux des autres sont réservés à la direction.",
  inputSchema: z.object({ person: z.string().min(1).max(80) }),
  execute: ({ person }, ctx) => {
    const requester = requesterOf(ctx.session.auth.current?.principalId);
    return requester ? readUserConversations(requester, person) : refuse(NO_REQUESTER);
  },
});
