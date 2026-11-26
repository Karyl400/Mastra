import { defineTool } from 'eve/tools';
import { z } from 'zod';

import { employeeByEmail } from '../../../../shared/read-handlers';

export default defineTool({
  description: 'Retrouve un collègue par son adresse email.',
  inputSchema: z.object({ email: z.string().email().max(120) }),
  execute: ({ email }, ctx) => employeeByEmail(ctx.session.auth.current?.principalId, email),
});
