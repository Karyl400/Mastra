import { and, desc, eq, gte, sql } from 'drizzle-orm';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { missions } from '../../../../infrastructure/database/schema';
import type { Mission } from '../../domain/entities/mission';
import type { MissionListFilter, MissionStore } from '../../domain/ports/mission.repository';
import { toMission, toMissionRow } from './mission.mapper';

export class DrizzleMissionStore implements MissionStore {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async save(mission: Mission): Promise<void> {
    await this.resolveDb().insert(missions).values(toMissionRow(mission));
  }

  async findById(id: string): Promise<Mission | null> {
    const rows = await this.resolveDb().select().from(missions).where(eq(missions.id, id));
    return rows[0] ? toMission(rows[0]) : null;
  }

  async list(filter: MissionListFilter, limit: number): Promise<Mission[]> {
    const where = filter.requesterUserId
      ? eq(missions.requesterUserId, filter.requesterUserId)
      : undefined;
    const rows = await this.resolveDb()
      .select()
      .from(missions)
      .where(where)
      .orderBy(desc(missions.createdAt))
      .limit(limit);
    return rows.map(toMission);
  }

  async countCreatedSince(userId: string, since: Date): Promise<number> {
    const rows = await this.resolveDb()
      .select({ total: sql<number>`count(*)` })
      .from(missions)
      .where(and(eq(missions.requesterUserId, userId), gte(missions.createdAt, since)));
    return Number(rows[0]?.total ?? 0);
  }
}
