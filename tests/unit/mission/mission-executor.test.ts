import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  Mission,
  MissionOutcome,
} from '../../../src/features/mission/domain/entities/mission';
import type {
  MissionNotifier,
  MissionRunner,
} from '../../../src/features/mission/domain/ports/mission-runner';
import { MissionExecutor } from '../../../src/features/mission/application/services/mission-executor';
import { createInMemoryMissions } from '../../../src/features/mission/infrastructure/repositories/in-memory-mission.board';

const mission = (id: string, over: Partial<Mission> = {}): Mission => ({
  id,
  requesterUserId: 'U1',
  channel: 'C1',
  threadTs: '1.1',
  goal: 'Veille',
  accessLevel: 'full',
  status: 'queued',
  result: null,
  error: null,
  cancelRequested: false,
  createdAt: new Date(),
  startedAt: null,
  finishedAt: null,
  ...over,
});

function setup(
  run: MissionRunner['run'],
  over: { maxConcurrent?: number; timeoutMs?: number } = {},
) {
  const kit = createInMemoryMissions();
  const delivered: Array<[string, MissionOutcome]> = [];
  const notifier: MissionNotifier = {
    deliver: async (m, outcome) => void delivered.push([m.id, outcome]),
  };
  const executor = new MissionExecutor({
    ...kit,
    runner: { run },
    notifier,
    now: () => new Date(),
    timeoutMs: over.timeoutMs ?? 10_000,
    pollMs: 50,
    maxConcurrent: over.maxConcurrent ?? 2,
    tickMs: 1000,
  });
  return { kit, executor, delivered };
}

describe('MissionExecutor', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('exécute, clôt et notifie le résultat', async () => {
    const { kit, executor, delivered } = setup(async () => 'synthèse');
    await kit.store.save(mission('a'));
    await executor.tick();
    await vi.advanceTimersByTimeAsync(10);
    expect((await kit.store.findById('a'))?.status).toBe('succeeded');
    expect(delivered).toEqual([['a', { status: 'succeeded', result: 'synthèse' }]]);
  });

  it('respecte le plafond de concurrence', async () => {
    let running = 0;
    let peak = 0;
    const { kit, executor } = setup(async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 100));
      running -= 1;
      return 'ok';
    });
    for (const id of ['a', 'b', 'c']) await kit.store.save(mission(id));
    await executor.tick();
    await vi.advanceTimersByTimeAsync(150);
    await executor.tick();
    await vi.advanceTimersByTimeAsync(150);
    expect(peak).toBe(2);
    expect((await kit.store.findById('c'))?.status).toBe('succeeded');
  });

  it('échoue proprement au délai maximal, sans fuite du détail', async () => {
    const { kit, executor, delivered } = setup(
      (_m, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('secret interne'))),
        ),
      { timeoutMs: 1000 },
    );
    await kit.store.save(mission('a'));
    await executor.tick();
    await vi.advanceTimersByTimeAsync(1100);
    const done = await kit.store.findById('a');
    expect(done?.status).toBe('failed');
    expect(JSON.stringify(delivered)).not.toContain('secret interne');
  });

  it('transforme un plantage du runner en échec générique', async () => {
    const { kit, executor } = setup(async () => {
      throw new Error('clé=abc');
    });
    await kit.store.save(mission('a'));
    await executor.tick();
    await vi.advanceTimersByTimeAsync(10);
    const done = await kit.store.findById('a');
    expect([done?.status, done?.error]).toEqual(['failed', 'La mission a échoué.']);
  });

  it('honore une annulation demandée pendant l’exécution', async () => {
    const { kit, executor, delivered } = setup(
      (_m, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('stop'))),
        ),
    );
    await kit.store.save(mission('a'));
    await executor.tick();
    await kit.control.requestCancel('a', new Date());
    await vi.advanceTimersByTimeAsync(120);
    expect((await kit.store.findById('a'))?.status).toBe('cancelled');
    expect(delivered).toEqual([['a', { status: 'cancelled' }]]);
  });

  it('fait échouer une mission restée en cours après un redémarrage', async () => {
    const { kit, executor, delivered } = setup(async () => 'ok', { timeoutMs: 1000 });
    await kit.store.save(
      mission('a', { status: 'running', startedAt: new Date(Date.now() - 5000) }),
    );
    await executor.tick();
    expect((await kit.store.findById('a'))?.status).toBe('failed');
    expect(delivered[0]?.[0]).toBe('a');
  });
});
