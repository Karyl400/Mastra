import type { MissionControl, MissionQueue } from '../../domain/ports/mission.repository';
import type { MissionNotifier, MissionRunner } from '../../domain/ports/mission-runner';

export interface MissionRunDeps {
  readonly queue: MissionQueue;
  readonly runner: MissionRunner;
  readonly notifier: MissionNotifier;
  readonly now: () => Date;
  readonly timeoutMs: number;
  readonly pollMs: number;
}

export interface MissionExecutorDeps extends MissionRunDeps {
  readonly control: MissionControl;
  readonly maxConcurrent: number;
  readonly tickMs: number;
}
