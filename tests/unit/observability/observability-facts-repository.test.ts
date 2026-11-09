import { describe, it, expect, afterEach } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import * as schema from '../../../src/infrastructure/database/schema';
import { DrizzleObservabilityFactsRepository } from '../../../src/features/observability/infrastructure/repositories/drizzle-observability-facts.repository';
import { parseSqliteTime } from '../../../src/features/observability/infrastructure/repositories/observability-fact-mappers';

let client: Client | null = null;

async function seed(rows: [string, string, string | null, string, (string | null)?][]) {
  client = createClient({ url: ':memory:' });
  await client.execute(
    `CREATE TABLE audit_logs (id TEXT PRIMARY KEY, action TEXT NOT NULL, actor_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'success', resource_id TEXT, details TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  );
  await client.execute(
    `CREATE TABLE notifications (id TEXT PRIMARY KEY, status TEXT, updated_at TEXT)`,
  );
  let i = 0;
  for (const [action, status, details, age, resourceId] of rows) {
    i += 1;
    await client.execute({
      sql: `INSERT INTO audit_logs (id, action, actor_id, status, resource_id, details, created_at) VALUES (?, ?, 'a', ?, ?, ?, datetime('now', ?))`,
      args: [String(i), action, status, resourceId ?? null, details, age],
    });
  }
  return new DrizzleObservabilityFactsRepository(() => drizzle(client!, { schema }));
}

afterEach(() => client?.close());

describe('parseSqliteTime', () => {
  it('lit le format datetime() de SQLite comme de l’UTC', () => {
    expect(parseSqliteTime('2026-11-06 12:00:00')).toBe(Date.UTC(2026, 10, 6, 12));
    expect(parseSqliteTime('nope')).toBeNull();
  });
});

describe('DrizzleObservabilityFactsRepository', () => {
  it('lit les runs, anciens comme nouveaux', async () => {
    const repo = await seed([
      ['AGENT_RUN', 'success', JSON.stringify({ durationMs: 4000 }), '-1 hours'],
      [
        'AGENT_RUN',
        'failure',
        JSON.stringify({ durationMs: 9000, servedLink: 'mistral', firstSignalMs: 800 }),
        '-2 hours',
      ],
      ['AGENT_RUN', 'success', '{oops', '-3 hours'],
      ['AGENT_RUN', 'success', JSON.stringify({ durationMs: 1 }), '-20 days'],
    ]);
    const facts = await repo.readFacts(new Date());
    expect(facts.runs).toHaveLength(3);
    expect(facts.runs.find((r) => r.status === 'failure')).toMatchObject({
      servedLink: 'mistral',
      firstSignalMs: 800,
    });
    expect(facts.runs.find((r) => r.durationMs === 4000)?.servedLink).toBeNull();
    expect(facts.unreadableDetails).toBe(1);
  });

  it('lit la sonde, la remise, les doublons, les refus et le dernier événement', async () => {
    const repo = await seed([
      [
        'MODEL_HEALTH',
        'failure',
        JSON.stringify({ links: [{ id: 'g', ok: false, ms: 1, error: 'x' }] }),
        '-5 hours',
      ],
      [
        'REMINDERS_DISPATCH',
        'success',
        JSON.stringify({ due: 1, sent: 1, failed: 0, skipped: 0, stale: 0 }),
        '-5 hours',
      ],
      [
        'SLACK_DEDUP',
        'success',
        JSON.stringify({ outcome: 'duplicate_shared', retryNum: 1 }),
        '-1 hours',
      ],
      ['RATE_LIMITED', 'denied', null, '-1 hours'],
      ['SLACK_MESSAGE', 'success', null, '-10 minutes'],
    ]);
    const facts = await repo.readFacts(new Date());
    expect(facts.health[0]!.links[0]).toMatchObject({ id: 'g', ok: false });
    expect(facts.dispatch[0]).toMatchObject({ due: 1, sent: 1 });
    expect(facts.dedup[0]).toMatchObject({ outcome: 'duplicate_shared', retryNum: 1 });
    expect(facts.rateLimited).toHaveLength(1);
    expect(Date.now() - facts.lastSlackEventAt!).toBeLessThan(15 * 60_000);
    expect(facts.strandedReminders).toBe(0);
  });

  it('lit une ligne de l’étape 2, une ancienne, un court-circuit, un refus et la troncature', async () => {
    const repo = await seed([
      [
        'AGENT_RUN',
        'success',
        JSON.stringify({
          durationMs: 4000,
          servedLink: 'groq',
          threadKey: 'abcdef0123',
          surface: 'dm',
          accessLevel: 'full',
          route: { tier: 'topic', requiredTool: 'findExpertise' },
          failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }],
          toolSpans: [{ tool: 'findExpertise', durationMs: 40, outcome: 'ok' }],
          cachedInputTokens: 100,
          ungrounded: { checked: 1, missing: 0 },
          inputTokens: 3000,
          toolCalls: ['findExpertise'],
          unsupportedClaim: null,
        }),
        '-1 hours',
        'knowledgeAgent',
      ],
      [
        'AGENT_RUN',
        'success',
        JSON.stringify({ durationMs: 3000 }),
        '-2 hours',
        'onboardingOrchestrator',
      ],
      [
        'SHORT_CIRCUIT',
        'success',
        JSON.stringify({ isDm: true, durationMs: 12 }),
        '-3 hours',
        'bare_greeting',
      ],
      ['AUTHZ_DENIED', 'denied', JSON.stringify({ isDirectMessage: false }), '-4 hours', null],
      ['RATE_LIMITED', 'denied', JSON.stringify({ rule: 'burst' }), '-5 hours', null],
    ]);
    const facts = await repo.readFacts(new Date());
    const [recent, old] = facts.runs;
    expect(recent).toMatchObject({
      agentId: 'knowledgeAgent',
      stage2: true,
      surface: 'dm',
      manager: true,
      routeTier: 'topic',
      requiredTool: 'findExpertise',
      threadKey: 'abcdef0123',
      cachedInputTokens: 100,
      failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }],
      toolSpans: [{ tool: 'findExpertise', durationMs: 40, outcome: 'ok' }],
      ungrounded: { checked: 1, missing: 0 },
      unsupportedClaim: false,
    });
    expect(old).toMatchObject({
      stage2: false,
      surface: null,
      failedLinks: null,
      toolSpans: null,
      ungrounded: null,
    });
    expect(facts.shortCircuits).toEqual([
      expect.objectContaining({ kind: 'bare_greeting', surface: 'dm', durationMs: 12 }),
    ]);
    expect(facts.authzDenied).toEqual([expect.objectContaining({ surface: 'channel' })]);
    expect(facts.rateLimited).toEqual([expect.objectContaining({ rule: 'burst' })]);
    expect(facts.read).toBe(5);
    expect(facts.truncated).toBe(false);
  });

  it('une table absente ne tue que ses propres faits', async () => {
    client = createClient({ url: ':memory:' });
    const repo = new DrizzleObservabilityFactsRepository(() => drizzle(client!, { schema }));
    const facts = await repo.readFacts(new Date());
    expect(facts.runs).toEqual([]);
    expect(facts.strandedReminders).toBeNull();
    expect(facts.unreadableTables).toEqual(expect.arrayContaining(['audit_logs', 'notifications']));
  });
});
