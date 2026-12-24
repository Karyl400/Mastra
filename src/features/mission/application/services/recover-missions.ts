import { errorMessage } from '../../../../shared/errors';
import { logger } from '../../../../shared/logger';
import type { MissionExecutorDeps } from './mission-deps';

export async function recoverStaleMissions(deps: MissionExecutorDeps): Promise<void> {
  const now = deps.now();
  const before = new Date(now.getTime() - deps.timeoutMs);
  const failed = await deps.control.failStale(before, now);
  for (const mission of failed) {
    await deps.notifier
      .deliver(mission, { status: 'failed', error: mission.error ?? 'La mission a échoué.' })
      .catch((error: unknown) => {
        logger.error('Mission recovery notice failed', {
          missionId: mission.id,
          error: errorMessage(error),
        });
      });
  }
}
