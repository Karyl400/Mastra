import { afterEach, describe, expect, it } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import * as schema from '../../../../src/infrastructure/database/schema';
import { DrizzleLoginCodeRepository } from '../../../../src/features/dashboard/infrastructure/repositories/login/drizzle-login-code.repository';
import { InMemoryLoginCodeRepository } from '../../../../src/features/dashboard/infrastructure/repositories/login/in-memory-login-code.repository';
import type { LoginCodeRepository } from '../../../../src/features/dashboard/domain/login/login-code.repository';

let client: Client | null = null;

async function drizzleRepo(): Promise<LoginCodeRepository> {
  client = createClient({ url: ':memory:' });
  await client.execute(
    'CREATE TABLE dashboard_login_codes (email text PRIMARY KEY NOT NULL, code_hash text NOT NULL, expires_at integer NOT NULL, attempts integer NOT NULL DEFAULT 0)',
  );
  return new DrizzleLoginCodeRepository(() => drizzle(client!, { schema }));
}

const T0 = new Date('2026-12-20T10:00:00Z');
const LATER = new Date(T0.getTime() + 600_000);
const SOON = new Date(T0.getTime() + 1);

afterEach(() => {
  client?.close();
  client = null;
});

describe.each([
  ['en mémoire', async () => new InMemoryLoginCodeRepository()],
  ['Drizzle contre libsql', drizzleRepo],
])('dépôt des codes de connexion (%s)', (_name, make) => {
  it('rend ok une fois puis none', async () => {
    const repo = await make();
    await repo.issue('a@x.com', 'h1', LATER);
    expect(await repo.consume('a@x.com', 'h1', T0)).toBe('ok');
    expect(await repo.consume('a@x.com', 'h1', T0)).toBe('none');
  });

  it('un nouveau code remplace l’ancien', async () => {
    const repo = await make();
    await repo.issue('a@x.com', 'h1', LATER);
    await repo.issue('a@x.com', 'h2', LATER);
    expect(await repo.consume('a@x.com', 'h1', T0)).toBe('wrong');
    expect(await repo.consume('a@x.com', 'h2', T0)).toBe('ok');
  });

  it('expire', async () => {
    const repo = await make();
    await repo.issue('a@x.com', 'h1', SOON);
    expect(await repo.consume('a@x.com', 'h1', LATER)).toBe('expired');
  });

  it('brûle le code au cinquième mauvais essai', async () => {
    const repo = await make();
    await repo.issue('a@x.com', 'h1', LATER);
    for (let i = 0; i < 5; i += 1) {
      expect(await repo.consume('a@x.com', 'nope', T0)).toBe('wrong');
    }
    expect(await repo.consume('a@x.com', 'h1', T0)).toBe('none');
  });
});
