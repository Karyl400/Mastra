import { makeScheduleCandidateInterview } from '../features/recruitment/application/tools/schedule-candidate-interview';
import { makeCancelCandidateInterview } from '../features/recruitment/application/tools/cancel-candidate-interview';
import { makeRescheduleCandidateInterview } from '../features/recruitment/application/tools/reschedule-candidate-interview';
import { makeOfferInterviewSlots } from '../features/recruitment/application/tools/offer-interview-slots';
import { DrizzleInterviewOfferRepository } from '../features/recruitment/infrastructure/repositories/booking/drizzle-interview-offer.repository';
import { slackInterviewConfirmationPresenter } from '../features/recruitment/infrastructure/handlers/interview-confirm-text';
import { DrizzleSentInterviewRepository } from '../features/recruitment/infrastructure/repositories/drizzle-sent-interview.repository';
import { eraseTools } from '../shared/agent-runtime';
import type { RuntimeDependencies } from './runtime-dependencies';

function chatOf(deps: RuntimeDependencies) {
  return {
    sendText: (channelId: string, text: string) => deps.chatProvider.sendMessage(channelId, text),
  };
}

export function buildRecruitmentTools(deps: RuntimeDependencies) {
  const { pendingInterviewEmailRepo: pending, directoryRepo } = deps;
  const chat = chatOf(deps);
  const flow = { chat, sent: new DrizzleSentInterviewRepository(), pending, directoryRepo };

  return eraseTools({
    scheduleCandidateInterview: makeScheduleCandidateInterview({
      chat,
      pending,
      presenter: slackInterviewConfirmationPresenter,
      directoryRepo,
    }),
    cancelCandidateInterview: makeCancelCandidateInterview(flow),
    rescheduleCandidateInterview: makeRescheduleCandidateInterview(flow),
    offerInterviewSlots: makeOfferInterviewSlots({
      chat,
      offers: new DrizzleInterviewOfferRepository(),
    }),
  });
}
