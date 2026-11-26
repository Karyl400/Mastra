import { defineTool } from 'eve/tools';

import { produceDocument } from '../lib/execution';
import { documentInput } from '../lib/inputs';
import { decideDocument } from '../lib/policies';
import { documentPrompt } from '../lib/prompts';

export default defineTool({
  description:
    "Produit un document d'accueil (guide, lettre, attestation). Pour un collègue, un accord est demandé.",
  inputSchema: documentInput,
  approval: { request: decideDocument, prompt: documentPrompt },
  execute: (input, ctx) =>
    produceDocument(
      input,
      { sessionId: ctx.session.id, callId: ctx.callId },
      ctx.session.auth.current?.principalId,
    ),
});
