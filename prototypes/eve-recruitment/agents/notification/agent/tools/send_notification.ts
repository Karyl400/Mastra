import { defineTool } from 'eve/tools';

import { sendInput } from '../lib/inputs';
import { sendNotice } from '../lib/execution';
import { decideSend } from '../lib/policies';
import { sendPrompt } from '../lib/prompts';

export default defineTool({
  description:
    "Envoie un email à un collègue. Le demandeur voit l'email complet et doit l'approuver avant tout envoi.",
  inputSchema: sendInput,
  approval: { request: decideSend, prompt: sendPrompt },
  execute: (input, ctx) =>
    sendNotice(input, {
      sessionId: ctx.session.id,
      callId: ctx.callId,
      principalId: ctx.session.auth.current?.principalId,
    }),
});
