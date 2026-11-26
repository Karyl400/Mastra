import { defineTool } from 'eve/tools';

import { interviewApprovalPolicy } from '../lib/approval-policy';
import { approvalPrompt } from '../lib/approval-prompt';
import { interviewInput } from '../lib/interview-input';
import { sendInterview } from '../lib/send-interview';

export default defineTool({
  description:
    "Envoie l'email d'invitation à un entretien pour un candidat externe. Le demandeur voit l'email complet et doit l'approuver avant tout envoi.",
  inputSchema: interviewInput,
  approval: { request: interviewApprovalPolicy, prompt: approvalPrompt },
  execute: (input, ctx) =>
    sendInterview(input, {
      sessionId: ctx.session.id,
      callId: ctx.callId,
      principalId: ctx.session.auth.current?.principalId,
    }),
});
