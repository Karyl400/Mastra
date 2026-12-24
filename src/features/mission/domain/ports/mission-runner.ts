import type { Mission, MissionOutcome } from '../entities/mission';

export interface MissionRunner {
  run(mission: Mission, signal: AbortSignal): Promise<string>;
}

export interface MissionNotifier {
  deliver(mission: Mission, outcome: MissionOutcome): Promise<void>;
}
