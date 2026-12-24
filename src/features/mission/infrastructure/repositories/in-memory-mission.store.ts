import type { Mission } from '../../domain/entities/mission';
import type { MissionListFilter, MissionStore } from '../../domain/ports/mission.repository';
import type { MissionBoard } from './in-memory-mission.board';

export class InMemoryMissionStore implements MissionStore {
  constructor(private readonly board: MissionBoard) {}

  async save(mission: Mission): Promise<void> {
    this.board.items.push({ ...mission });
  }

  async findById(id: string): Promise<Mission | null> {
    return this.board.items.find((item) => item.id === id) ?? null;
  }

  async list(filter: MissionListFilter, limit: number): Promise<Mission[]> {
    return this.board.items
      .filter((item) => !filter.requesterUserId || item.requesterUserId === filter.requesterUserId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async countCreatedSince(userId: string, since: Date): Promise<number> {
    return this.board.items.filter((i) => i.requesterUserId === userId && i.createdAt >= since)
      .length;
  }
}
