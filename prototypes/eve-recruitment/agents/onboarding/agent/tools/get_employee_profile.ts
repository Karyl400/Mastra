import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { profileByEmail } from '../../../../shared/read-handlers';

export default defineTool({
  description:
    "Rend la fiche d'un collègue. Chacun lit la sienne ; celle d'un autre est réservée à la direction.",
  inputSchema: z.object({ email: z.string().email().max(120) }),
  execute: ({ email }, ctx) => profileByEmail(ctx.session.auth.current?.principalId, email),
});
