import type { EmailAttachment, EmailProvider } from '../../../domain/ports/providers';
import type { EmailBody } from '../../../domain/services/email-body';
import { noEmDash } from './no-em-dash';

export class CleanEmailProvider implements EmailProvider {
  constructor(readonly inner: EmailProvider) {}

  sendEmail(
    to: string,
    subject: string,
    body: EmailBody,
    attachments?: EmailAttachment[],
  ): Promise<void> {
    const clean = { ...body, html: noEmDash(body.html), text: noEmDash(body.text) };
    return this.inner.sendEmail(to, noEmDash(subject), clean, attachments);
  }
}
