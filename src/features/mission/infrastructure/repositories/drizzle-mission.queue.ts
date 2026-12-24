import { and, asc, eq, inArray } from 'drizzle-orm';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { missions } from '../../../../infrastructure/database/schema';
import { affectedRowsOrThrow } from '../../../../shared/rows-affected';
import type { Mission, MissionOutcome } from '../../domain/entities/mission';
import type { MissionQueue } from '../../domain/ports/mission.repository';
import { finishColumns } from './mission-finish-columns';
import { toMission } from './mission.mapper';

const CLAIM_ATTEMPTS = 3;

export class DrizzleMissionQueue implements MissionQueue {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async claimNext(now: Date): Promise<Mission | null> {
    const db = this.resolveDb();
    for (let attempt = 0; attempt < CLAIM_ATTEMPTS; attempt += 1) {
      const next = await db
        .select()
        .from(missions)
        .where(eq(missions.status, 'queued'))
        .orderBy(asc(missions.createdAt))
        .limit(1);
      if (!next[0]) {
        return null;
      }
      const taken = await db
        .update(missions)
        .set({ status: 'running', startedAt: now })
        .where(and(eq(missions.id, next[0].id), eq(missions.status, 'queued')));
      if (affectedRowsOrThrow(taken, 'la prise d’une mission') === 1) {
        return toMission({ ...next[0], status: 'running', startedAt: now });
      }
    }
    return null;
  }

  async finish(id: string, outcome: MissionOutcome, now: Date): Promise<boolean> {
    const done = await this.resolveDb()
      .update(missions)
      .set(finishColumns(outcome, now))
      .where(and(eq(missions.id, id), eq(missions.status, 'running')));
    return affectedRowsOrThrow(done, 'la clôture d’une mission') === 1;
  }

  async isCancelRequested(id: string): Promise<boolean> {
    const rows = await this.resolveDb().select().from(missions).where(eq(missions.id, id));
    return rows[0]?.cancelRequested ?? false;
  }

  async hasActive(userId: string): Promise<boolean> {
    const rows = await this.resolveDb()
      .select()
      .from(missions)
      .where(
        and(eq(missions.requesterUserId, userId), inArray(missions.status, ['queued', 'running'])),
      )
      .limit(1);
    return rows.length > 0;
  }
}
