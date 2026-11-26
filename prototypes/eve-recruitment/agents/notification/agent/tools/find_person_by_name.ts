import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { byName } from '../../../../shared/read-handlers';

export default defineTool({
  description:
    "Retrouve une personne de l'annuaire par son nom. Sur ambiguïté, ne rend aucun identifiant.",
  inputSchema: z.object({ name: z.string().min(1).max(80) }),
  execute: ({ name }, ctx) => byName(ctx.session.auth.current?.principalId, name),
});
