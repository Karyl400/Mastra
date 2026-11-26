import { sanitizeDocumentText } from '../../../../vendor/src/shared/security/agent-output';
import type { ReminderInput, SendInput } from './inputs';

const clean = (text: string): string => sanitizeDocumentText(text).text;

export function sendPrompt({ input }: { input: SendInput }): string {
  return [
    `Envoyer cet email à ${input.recipientEmail} ?`,
    '',
    `Objet : ${clean(input.subject)}`,
    '',
    clean(input.body),
  ].join('\n');
}

export function reminderPrompt({ input }: { input: ReminderInput }): string {
  const who = input.recipientEmail ?? 'toi';
  return `Programmer ce rappel pour ${who}, le ${input.dueOn} au matin ?\n\n${clean(input.message)}`;
}
