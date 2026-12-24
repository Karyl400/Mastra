import { errorMessage } from '../../../../shared/errors';
import { logger } from '../../../../shared/logger';
import type { Mission, MissionOutcome } from '../../domain/entities/mission';
import type { MissionRunDeps } from './mission-deps';
import { FAILURE_MESSAGE, abortOutcome, watchMission } from './mission-watch';

async function settle(deps: MissionRunDeps, mission: Mission): Promise<MissionOutcome> {
  const controller = new AbortController();
  const stopWatching = watchMission(deps, mission, controller);
  try {
    const result = await deps.runner.run(mission, controller.signal);
    return controller.signal.aborted
      ? abortOutcome(controller.signal)
      : { status: 'succeeded', result };
  } catch (error) {
    if (controller.signal.aborted) {
      return abortOutcome(controller.signal);
    }
    logger.warn('Mission failed', { missionId: mission.id, error: errorMessage(error) });
    return { status: 'failed', error: FAILURE_MESSAGE };
  } finally {
    stopWatching();
  }
}

export async function runMission(deps: MissionRunDeps, mission: Mission): Promise<void> {
  const outcome = await settle(deps, mission);
  const closed = await deps.queue.finish(mission.id, outcome, deps.now());
  if (!closed) {
    return;
  }
  await deps.notifier.deliver(mission, outcome).catch((error: unknown) => {
    logger.error('Mission delivery failed', { missionId: mission.id, error: errorMessage(error) });
  });
}
