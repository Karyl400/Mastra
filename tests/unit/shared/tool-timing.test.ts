import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

import { isTimed, timeTools, withToolTiming } from '../../../src/shared/observability/tool-timing';
import { isDenial } from '../../../src/shared/observability/tool-denial';
import { runInTurn } from '../../../src/shared/observability/turn-recorder';

class FakeTool {
  constructor(
    readonly id: string,
    readonly execute: (input: unknown, ctx?: unknown) => Promise<unknown>,
  ) {}
}

describe('withToolTiming', () => {
  it('ok : rend le résultat, note la durée, ni argument ni résultat', async () => {
    const tool = withToolTiming(
      'findPersonByName',
      new FakeTool('findPersonByName', async () => ({ name: 'Awa' })),
    );
    const { value, turn } = await runInTurn(() => tool.execute({ name: 'secret' }));
    expect(value).toEqual({ name: 'Awa' });
    expect(turn.toolSpans).toHaveLength(1);
    expect(turn.toolSpans[0]).toMatchObject({ tool: 'findPersonByName', outcome: 'ok' });
    expect(JSON.stringify(turn)).not.toMatch(/secret|Awa/);
  });

  it('threw : relance l’erreur d’origine, identique', async () => {
    const boom = new Error('panne');
    const tool = withToolTiming(
      'sendNotification',
      new FakeTool('sendNotification', async () => {
        throw boom;
      }),
    );
    const outcome = runInTurn(() => tool.execute({}));
    await expect(outcome).rejects.toBe(boom);
  });

  it('denied : reconnu sur la forme de refus des outils', async () => {
    const tool = withToolTiming(
      'getEmployeeProfile',
      new FakeTool('getEmployeeProfile', async () => ({
        found: false,
        reason: 'not_authorized',
      })),
    );
    const { turn } = await runInTurn(() => tool.execute({}));
    expect(turn.toolSpans[0]?.outcome).toBe('denied');
  });

  it('garde le prototype et les autres propriétés de l’outil', () => {
    const tool = withToolTiming('x', new FakeTool('x', async () => null));
    expect(tool).toBeInstanceOf(FakeTool);
    expect(tool.id).toBe('x');
    expect(isTimed(tool)).toBe(true);
  });

  it('isDenial', () => {
    expect(isDenial({ reason: 'forbidden' })).toBe(true);
    expect(isDenial({ reason: 'requester_denied' })).toBe(true);
    expect(isDenial({ reason: 'no_match' })).toBe(false);
    expect(isDenial(null)).toBe(false);
  });

  it('timeTools enveloppe chaque entrée', () => {
    const tools = timeTools({
      a: new FakeTool('a', async () => 1),
      b: new FakeTool('b', async () => 2),
    });
    expect(Object.values(tools).every(isTimed)).toBe(true);
  });

  it('tous les outils du registre sont enveloppés', () => {
    const source = readFileSync('src/infrastructure/agent-runtimes/mastra/mastra-agent.ts', 'utf8');
    expect(source).toMatch(/toMastraTools\(/);
    const adapter = readFileSync(
      'src/infrastructure/agent-runtimes/mastra/to-mastra-tools.ts',
      'utf8',
    );
    expect(adapter).toMatch(/return timeTools\(/);
  });
});
