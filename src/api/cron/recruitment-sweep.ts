import { remindUpcoming } from './recruitment-reminders';
import { logger } from '../../shared/logger';
import { SlackAdapter } from '../../features/notification/infrastructure/providers/slack.adapter';
import { askInterviewFeedback } from '../../features/recruitment/application/services/feedback/ask-interview-feedback';
import {
  pruneCandidateRecords,
  type CandidateRecordsPruned,
} from '../../features/recruitment/application/services/prune-candidate-records';
import { DrizzleRecruitmentRecords } from '../../features/recruitment/infrastructure/repositories/feedback/drizzle-recruitment-records';

async function askFeedback(records: DrizzleRecruitmentRecords, botToken: string) {
  try {
    const chat = new SlackAdapter(botToken);
    return await askInterviewFeedback({
      interviews: records,
      feedback: records,
      sendDirectMessage: async (userId, text) => {
        await chat.sendMessage(userId, text);
      },
    });
  } catch (error) {
    logger.warn('Relances d’avis (cron) — balayage abandonné', { error: String(error) });
    return null;
  }
}

export async function sweepRecruitment(botToken: string): Promise<{
  candidates: CandidateRecordsPruned;
  feedback: Awaited<ReturnType<typeof askFeedback>>;
  reminders: Awaited<ReturnType<typeof remindUpcoming>>;
}> {
  const records = new DrizzleRecruitmentRecords();
  const feedback = await askFeedback(records, botToken);
  const reminders = await remindUpcoming();
  return { feedback, reminders, candidates: await pruneCandidateRecords(records) };
}
