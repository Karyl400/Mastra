import type { ReminderInput, SendInput } from './inputs';

export function sendPrompt({ input }: { input: SendInput }): string {
  return [
    `Envoyer cet email à ${input.recipientEmail} ?`,
    '',
    `Objet : ${input.subject}`,
    '',
    input.body,
  ].join('\n');
}

export function reminderPrompt({ input }: { input: ReminderInput }): string {
  const who = input.recipientEmail ?? 'toi';
  return `Programmer ce rappel pour ${who}, le ${input.dueOn} au matin ?\n\n${input.message}`;
}
