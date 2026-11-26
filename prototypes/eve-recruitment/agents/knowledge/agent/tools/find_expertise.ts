import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { byTopic } from '../../../../shared/read-handlers';

export default defineTool({
  description: 'Dit qui s’occupe d’un sujet (compétence ou poste) dans l’équipe.',
  inputSchema: z.object({ topic: z.string().min(1).max(60) }),
  execute: ({ topic }, ctx) => byTopic(ctx.session.auth.current?.principalId, topic),
});
