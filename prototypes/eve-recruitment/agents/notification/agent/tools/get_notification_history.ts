import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { requesterFor } from '../../../../shared/people';
import { refuse, NO_REQUESTER, readableTarget } from '../../../../shared/read-handlers';
import { historyFor } from '../lib/execution';

export default defineTool({
  description:
    'Rend les cinq derniers emails envoyés à une personne (objet et date, jamais le corps).',
  inputSchema: z.object({ recipientEmail: z.string().email().max(120) }),
  execute: ({ recipientEmail }, ctx) => {
    const requester = requesterFor(ctx.session.auth.current?.principalId);
    if (!requester) return refuse(NO_REQUESTER);
    const target = readableTarget(requester, recipientEmail);
    return target
      ? { found: true, notices: historyFor(target.id) }
      : refuse("Je n'ai pas accès à ce dossier.");
  },
});
