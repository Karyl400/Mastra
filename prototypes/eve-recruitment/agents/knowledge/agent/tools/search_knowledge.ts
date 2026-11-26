import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { searchKnowledge } from '../lib/knowledge-search';
import { NO_REQUESTER, refuse, requesterOf } from '../lib/requester';

export default defineTool({
  description: 'Cherche ce qui a été dit dans les canaux dont le demandeur est membre.',
  inputSchema: z.object({ query: z.string().min(2).max(120) }),
  execute: ({ query }, ctx) => {
    const requester = requesterOf(ctx.session.auth.current?.principalId);
    return requester ? searchKnowledge(requester, query) : refuse(NO_REQUESTER);
  },
});
