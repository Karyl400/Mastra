import { listUpcomingInterviews } from '../../../../recruitment/application/services/upcoming/list-upcoming-interviews';
import { upcomingListerOf } from '../../../../recruitment/domain/ports/upcoming-interview.lister';
import { parseUpcomingRequest } from '../../../../recruitment/domain/services/upcoming/upcoming-request';
import { sayAndRemember } from '../conversation-memory';
import type { SlackHandlerInternals } from '../handler-internals';

type Turn = Parameters<typeof sayAndRemember>[1];

export function asksForUpcoming(
  self: SlackHandlerInternals,
  event: { channel?: string; user?: string; text?: string },
): boolean {
  const lister = upcomingListerOf(self.pendingEmailRepo);
  const direct = Boolean(event.channel?.startsWith('D'));
  return Boolean(lister && event.user && direct && parseUpcomingRequest(event.text ?? ''));
}

export async function resolveUpcomingInterviews(
  self: SlackHandlerInternals,
  input: Turn & { user: string | undefined; text: string; channel: string },
): Promise<boolean> {
  const lister = upcomingListerOf(self.pendingEmailRepo);
  const request = parseUpcomingRequest(input.text);
  if (!lister || !request || !input.user || !asksForUpcoming(self, input)) {
    return false;
  }
  const reply = await listUpcomingInterviews(
    { lister, now: self.now },
    { userId: input.user, days: request.days },
  );
  await sayAndRemember(self, { ...input, remember: false }, reply);
  return true;
}
