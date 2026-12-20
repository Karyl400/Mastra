import { getDb, type DatabaseInstance } from '../../../../../infrastructure/database/connection';
import {
  RECRUITMENT_WINDOW_DAYS,
  type RecruitmentFacts,
  type RecruitmentFactsRepository,
} from '../../../domain/recruitment/recruitment-facts';
import { readPendingAndFeedback, readSentRows, readSlots } from './recruitment-fact-queries';
import { assemble } from './recruitment-fact-assembly';

export class DrizzleRecruitmentFactsRepository implements RecruitmentFactsRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async readFacts(now: Date): Promise<RecruitmentFacts> {
    const db = this.resolveDb();
    const at = now.getTime();
    const unreadable: string[] = [];
    const windowStart = at - RECRUITMENT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
    const sent = await readSentRows(db, at, windowStart, unreadable);
    const base = await readPendingAndFeedback(db, windowStart, unreadable);
    const rest = { ...base, slots: await readSlots(db, windowStart, unreadable) };
    return assemble(at, sent, rest, unreadable);
  }
}
