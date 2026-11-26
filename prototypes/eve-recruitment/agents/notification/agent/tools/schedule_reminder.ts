import { defineTool } from 'eve/tools';

import { scheduleNotice } from '../lib/execution';
import { reminderInput } from '../lib/inputs';
import { decideReminder } from '../lib/policies';
import { reminderPrompt } from '../lib/prompts';

export default defineTool({
  description:
    'Programme un rappel pour un jour donné (granularité du jour, il part le matin). Un rappel pour un collègue demande un accord.',
  inputSchema: reminderInput,
  approval: { request: decideReminder, prompt: reminderPrompt },
  execute: (input, ctx) => scheduleNotice(input, ctx.session.auth.current?.principalId),
});
