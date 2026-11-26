import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { listMyChannels } from '../lib/channel-reads';
import { NO_REQUESTER, refuse, requesterOf } from '../lib/requester';

export default defineTool({
  description: 'Liste les canaux dont le demandeur est membre.',
  inputSchema: z.object({}),
  execute: (_input, ctx) => {
    const requester = requesterOf(ctx.session.auth.current?.principalId);
    return requester ? listMyChannels(requester) : refuse(NO_REQUESTER);
  },
});
