import type { Mission } from '../../domain/entities/mission';
import type {
  MissionControl,
  MissionQueue,
  MissionStore,
} from '../../domain/ports/mission.repository';
import { InMemoryMissionControl } from './in-memory-mission.control';
import { InMemoryMissionQueue } from './in-memory-mission.queue';
import { InMemoryMissionStore } from './in-memory-mission.store';

export interface MissionBoard {
  items: Mission[];
}

export function createInMemoryMissions(): {
  store: MissionStore;
  queue: MissionQueue;
  control: MissionControl;
} {
  const board: MissionBoard = { items: [] };
  return {
    store: new InMemoryMissionStore(board),
    queue: new InMemoryMissionQueue(board),
    control: new InMemoryMissionControl(board),
  };
}

export function replaceMission(board: MissionBoard, updated: Mission): void {
  const index = board.items.findIndex((item) => item.id === updated.id);
  if (index >= 0) {
    board.items[index] = updated;
  }
}
