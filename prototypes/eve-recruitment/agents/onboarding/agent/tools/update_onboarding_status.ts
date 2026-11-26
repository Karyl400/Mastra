import { defineTool } from 'eve/tools';

import { applyStatus } from '../lib/execution';
import { statusInput } from '../lib/inputs';
import { decideStatus } from '../lib/policies';
import { statusPrompt } from '../lib/prompts';

export default defineTool({
  description:
    "Change l'avancement du parcours d'accueil. Pour un collègue, un accord est demandé.",
  inputSchema: statusInput,
  approval: { request: decideStatus, prompt: statusPrompt },
  execute: (input, ctx) => applyStatus(input, ctx.session.auth.current?.principalId),
});
