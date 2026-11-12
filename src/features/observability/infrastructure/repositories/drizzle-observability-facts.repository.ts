import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import type {
  ObservabilityFacts,
  ObservabilityFactsRepository,
} from '../../domain/ports/observability-facts.repository';
import { splitRows } from './audit-row-routing';
import {
  CAP,
  readAuditRows,
  readLastSlackEvent,
  readStrandedReminders,
} from './observability-queries';

export class DrizzleObservabilityFactsRepository implements ObservabilityFactsRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async readFacts(_now: Date): Promise<ObservabilityFacts> {
    const db = this.resolveDb();
    const unreadable: string[] = [];
    const [rows, strandedReminders, lastSlackEventAt] = await Promise.all([
      readAuditRows(db, unreadable),
      readStrandedReminders(db, unreadable),
      readLastSlackEvent(db, unreadable),
    ]);
    return {
      ...splitRows(rows),
      strandedReminders,
      lastSlackEventAt,
      unreadableTables: unreadable,
      read: rows.length,
      truncated: rows.length >= CAP,
    };
  }
}
