import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { join, resolve } from 'node:path';

import * as schema from '../../../src/infrastructure/database/schema';
import { referenceTree } from '../reference-tree';
import { between, pickFrom, seeded, type Random } from '../seeded-random';
import { AUDIT_ACTIONS, auditDetails } from './audit-row-details';

type Repository = new (resolveDb: () => unknown) => { readFacts(now: Date): Promise<unknown> };

const REPOSITORY =
  'src/features/observability/infrastructure/repositories/drizzle-observability-facts.repository.ts';
const AUDIT_TABLE = `CREATE TABLE audit_logs (id TEXT PRIMARY KEY, action TEXT NOT NULL, actor_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success', resource_id TEXT, details TEXT, created_at TEXT NOT NULL)`;

async function fillAudit(client: Client, r: Random): Promise<void> {
  await client.execute(AUDIT_TABLE);
  for (let i = 0; i < 400; i += 1) {
    const action = pickFrom(r, ['AGENT_RUN', 'AGENT_RUN', ...AUDIT_ACTIONS]);
    const hours = between(r, 0, 330) + (r() < 0.1 ? 360 : 0);
    const created = r() < 0.03 ? `'pas une date'` : `datetime('now', '-${hours} hours')`;
    await client.execute({
      sql: `INSERT INTO audit_logs (id, action, actor_id, status, resource_id, details, created_at)
            VALUES (?, ?, 'a', ?, ?, ?, ${created})`,
      args: [
        String(i),
        action,
        pickFrom(r, ['success', 'failure', 'denied']),
        r() < 0.7 ? 'knowledgeAgent' : null,
        auditDetails(r, action),
      ],
    });
  }
}

async function fillNotifications(client: Client, r: Random): Promise<void> {
  await client.execute(
    `CREATE TABLE notifications (id TEXT PRIMARY KEY, status TEXT, updated_at TEXT)`,
  );
  for (let i = 0; i < 20; i += 1) {
    await client.execute({
      sql: `INSERT INTO notifications VALUES (?, ?, datetime('now', ?))`,
      args: [String(i), r() < 0.5 ? 'sending' : 'sent', `-${between(r, 0, 12)} hours`],
    });
  }
}

async function sameFacts(before: Repository, after: Repository, seed: number): Promise<boolean> {
  const r = seeded(seed);
  const client = createClient({ url: ':memory:' });
  if (seed % 7 !== 0) {
    await fillAudit(client, r);
  }
  if (seed % 5 !== 0) {
    await fillNotifications(client, r);
  }
  const db = () => drizzle(client, { schema });
  const now = new Date();
  const [a, b] = [await new before(db).readFacts(now), await new after(db).readFacts(now)];
  client.close();
  return JSON.stringify(a) === JSON.stringify(b);
}

const ref = process.argv[2] ?? 'HEAD';
const load = async (root: string) =>
  (await import(join(root, REPOSITORY))).DrizzleObservabilityFactsRepository as Repository;
const [before, after] = [await load(referenceTree(ref, ['src'])), await load(resolve('.'))];
const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
const verdicts = await Promise.all(seeds.map((seed) => sameFacts(before, after, seed)));
const differing = seeds.filter((_, i) => !verdicts[i]);
console.log(`référence ${ref} · ${seeds.length} bases générées · écarts : ${differing.length}`);
process.exit(differing.length === 0 ? 0 : 1);
