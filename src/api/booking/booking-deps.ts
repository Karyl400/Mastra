import { createEmailProvider } from '../../features/notification/infrastructure/providers/email-provider.factory';
import { SlackAdapter } from '../../features/notification/infrastructure/providers/slack.adapter';
import type { BookingDeps } from '../../features/recruitment/application/services/booking/book-interview-slot';
import { DrizzleInterviewOfferRepository } from '../../features/recruitment/infrastructure/repositories/booking/drizzle-interview-offer.repository';
import { DrizzleSentInterviewRepository } from '../../features/recruitment/infrastructure/repositories/drizzle-sent-interview.repository';

let wired: BookingDeps | null = null;

export function bookingDeps(): BookingDeps {
  if (wired) {
    return wired;
  }
  const botToken = process.env.SLACK_BOT_TOKEN ?? '';
  const chat = new SlackAdapter(botToken);
  const email = createEmailProvider();
  wired = {
    offers: new DrizzleInterviewOfferRepository(),
    sent: new DrizzleSentInterviewRepository(),
    notifyRequester: (userId, text) => chat.sendMessage(userId, text),
    sendEmail: (to, subject, body) => email.sendEmail(to, subject, body),
  };
  return wired;
}
