import { logger } from '../../../../../shared/logger';
import type { RescheduleFlowDeps } from './reschedule-flow';

export async function requesterEmail(deps: RescheduleFlowDeps, slackUserId: string) {
  try {
    return (await deps.directoryRepo?.findBySlackUserId(slackUserId))?.email ?? undefined;
  } catch (error) {
    logger.warn('Adresse du demandeur non résolue', { error: String(error) });
    return undefined;
  }
}
