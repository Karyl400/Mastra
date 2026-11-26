import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { expertsOn } from '../../../../shared/people-lookup';
import { NO_REQUESTER, refuse, requesterOf } from '../lib/requester';

export default defineTool({
  description: 'Dit qui s’occupe d’un sujet (compétence ou poste) dans l’équipe.',
  inputSchema: z.object({ topic: z.string().min(1).max(60) }),
  execute: ({ topic }, ctx) => {
    if (!requesterOf(ctx.session.auth.current?.principalId)) return refuse(NO_REQUESTER);
    const experts = expertsOn(topic);
    return experts.length ? { found: true, experts } : { found: false, reason: 'no_match' };
  },
});
