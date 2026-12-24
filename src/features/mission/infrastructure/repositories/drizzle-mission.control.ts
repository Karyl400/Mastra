import { and, eq, lt } from 'drizzle-orm';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { missions } from '../../../../infrastructure/database/schema';
import { affectedRowsOrThrow } from '../../../../shared/rows-affected';
import type { Mission } from '../../domain/entities/mission';
import type { CancelVerdict, MissionControl } from '../../domain/ports/mission.repository';
import { toMission } from './mission.mapper';

const STALE_MESSAGE = 'La mission a dépassé le délai maximal ou le service a redémarré.';

export class DrizzleMissionControl implements MissionControl {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async requestCancel(id: string, now: Date): Promise<CancelVerdict> {
    const db = this.resolveDb();
    const queued = await db
      .update(missions)
      .set({ status: 'cancelled', finishedAt: now })
      .where(and(eq(missions.id, id), eq(missions.status, 'queued')));
    if (affectedRowsOrThrow(queued, 'l’annulation d’une mission en attente') === 1) {
      return 'cancelled';
    }
    const running = await db
      .update(missions)
      .set({ cancelRequested: true })
      .where(and(eq(missions.id, id), eq(missions.status, 'running')));
    if (affectedRowsOrThrow(running, 'la demande d’annulation') === 1) {
      return 'requested';
    }
    const known = await db.select().from(missions).where(eq(missions.id, id));
    return known.length > 0 ? 'not_active' : 'not_found';
  }

  async failStale(startedBefore: Date, now: Date): Promise<Mission[]> {
    const db = this.resolveDb();
    const stale = await db
      .select()
      .from(missions)
      .where(and(eq(missions.status, 'running'), lt(missions.startedAt, startedBefore)));
    const failed: Mission[] = [];
    for (const row of stale) {
      const done = await db
        .update(missions)
        .set({ status: 'failed', error: STALE_MESSAGE, finishedAt: now })
        .where(and(eq(missions.id, row.id), eq(missions.status, 'running')));
      if (affectedRowsOrThrow(done, 'la clôture des missions périmées') === 1) {
        failed.push(toMission({ ...row, status: 'failed', error: STALE_MESSAGE, finishedAt: now }));
      }
    }
    return failed;
  }
}
