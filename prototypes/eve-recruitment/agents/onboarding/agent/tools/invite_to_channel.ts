import { defineTool } from 'eve/tools';

import { inviteTo } from '../lib/execution';
import { inviteInput } from '../lib/inputs';
import { decideInvite } from '../lib/policies';
import { invitePrompt } from '../lib/prompts';

export default defineTool({
  description: 'Invite un collègue dans un canal. Réservé à la direction, avec accord.',
  inputSchema: inviteInput,
  approval: { request: decideInvite, prompt: invitePrompt },
  execute: (input, ctx) => inviteTo(input, ctx.session.auth.current?.principalId),
});
