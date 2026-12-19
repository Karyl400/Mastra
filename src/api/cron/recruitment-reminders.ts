import { logger } from '../../shared/logger';
import { createEmailProvider } from '../../features/notification/infrastructure/providers/email-provider.factory';
import { DrizzleDirectoryRepository } from '../../features/directory/infrastructure/repositories/drizzle-directory.repository';
import { remindCandidates } from '../../features/recruitment/application/services/reminder/remind-candidates';
import { DrizzleInterviewLedger } from '../../features/recruitment/infrastructure/repositories/feedback/drizzle-interview-ledger';

export async function remindUpcoming() {
  try {
    const directory = new DrizzleDirectoryRepository();
    const email = createEmailProvider();
    return await remindCandidates({
      interviews: new DrizzleInterviewLedger(),
      sendEmail: (to, subject, body) => email.sendEmail(to, subject, body),
      resolveContact: async (userId) =>
        (await directory.findBySlackUserId(userId))?.email ?? undefined,
    });
  } catch (error) {
    logger.warn('Rappels de candidats (cron) — balayage abandonné', { error: String(error) });
    return null;
  }
}
