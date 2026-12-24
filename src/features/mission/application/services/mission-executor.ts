import { errorMessage } from '../../../../shared/errors';
import { logger } from '../../../../shared/logger';
import type { Mission } from '../../domain/entities/mission';
import type { MissionExecutorDeps } from './mission-deps';
import { recoverStaleMissions } from './recover-missions';
import { runMission } from './run-mission';

export class MissionExecutor {
  private active = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly deps: MissionExecutorDeps) {}

  async tick(): Promise<void> {
    await recoverStaleMissions(this.deps).catch((error: unknown) => {
      logger.warn('Mission recovery failed', { error: errorMessage(error) });
    });
    while (this.active < this.deps.maxConcurrent) {
      const next = await this.deps.queue.claimNext(this.deps.now());
      if (!next) {
        return;
      }
      this.active += 1;
      void this.launch(next);
    }
  }

  private async launch(mission: Mission): Promise<void> {
    try {
      await runMission(this.deps, mission);
    } catch (error) {
      logger.error('Mission run crashed', { missionId: mission.id, error: errorMessage(error) });
    } finally {
      this.active -= 1;
    }
  }

  start(): void {
    if (this.timer) {
      return;
    }
    this.timer = setInterval(() => void this.tick().catch(() => undefined), this.deps.tickMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
    this.timer = null;
  }
}
