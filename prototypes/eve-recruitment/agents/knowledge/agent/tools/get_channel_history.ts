import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { readChannel } from '../lib/channel-reads';
import { NO_REQUESTER, refuse, requesterOf } from '../lib/requester';

export default defineTool({
  description:
    "Lit l'essentiel d'un canal dont le demandeur est membre. Les extraits sont les plus porteurs d'information, pas les plus récents.",
  inputSchema: z.object({ channel: z.string().min(1).max(80) }),
  execute: ({ channel }, ctx) => {
    const requester = requesterOf(ctx.session.auth.current?.principalId);
    return requester ? readChannel(requester, channel) : refuse(NO_REQUESTER);
  },
});
