import { describe, it, expect } from 'vitest';

import { DETERMINISTIC_REPLIES } from '../../../src/features/notification/domain/services/deterministic-replies';
import { makeSlackHandler } from '../../helpers/slack-handler';
import { SHORT_CIRCUIT_PAYLOADS } from '../../helpers/short-circuit-payloads';

type Entry = { action: string; resourceId?: string; details?: Record<string, unknown> };

async function traceOf(name: string): Promise<Entry[]> {
  const payload = SHORT_CIRCUIT_PAYLOADS[name]!;
  const entries: Entry[] = [];
  const harness = makeSlackHandler({
    auditSink: async (entry) => {
      entries.push(entry);
    },
  });
  await harness.handler.handleMessage({
    type: 'message',
    user: 'U0BJBDGTJUD',
    text: payload.text,
    ...(payload.subtype ? { subtype: payload.subtype } : {}),
    channel: 'D0MOCKDM01',
    channel_type: 'im',
    ts: '1700000000.001400',
  });
  await new Promise((r) => setTimeout(r, 0));
  return entries.filter((e) => e.action === 'SHORT_CIRCUIT');
}

describe('SHORT_CIRCUIT', () => {
  it('chaque court-circuit de la table a une charge d’essai', () => {
    expect(Object.keys(SHORT_CIRCUIT_PAYLOADS).sort()).toEqual(
      DETERMINISTIC_REPLIES.map((e) => e.name).sort(),
    );
  });

  it.each(DETERMINISTIC_REPLIES.map((e) => e.name))('%s écrit sa trace', async (name) => {
    const trace = await traceOf(name);
    expect(trace).toHaveLength(1);
    expect(trace[0]).toMatchObject({ resourceId: name, details: { isDm: true } });
    expect(Object.keys(trace[0]!.details ?? {}).sort()).toEqual(['durationMs', 'isDm']);
  });

  it('un échec d’écriture perd la trace, jamais la réponse', async () => {
    const harness = makeSlackHandler({
      auditSink: async () => {
        throw new Error('turso indisponible');
      },
    });
    await harness.handler.handleMessage({
      type: 'message',
      user: 'U0BJBDGTJUD',
      text: 'bonjour',
      channel: 'D0MOCKDM01',
      channel_type: 'im',
      ts: '1700000000.001400',
    });
    expect(harness.postedTexts().length).toBeGreaterThan(0);
  });
});

describe('SHORT_CIRCUIT — acteur', () => {
  async function actorsOf(name: string): Promise<string[]> {
    const payload = SHORT_CIRCUIT_PAYLOADS[name]!;
    const actors: string[] = [];
    const harness = makeSlackHandler({
      auditSink: async (entry) => {
        if (entry.action === 'SHORT_CIRCUIT') {
          actors.push(JSON.stringify(entry));
        }
      },
    });
    await harness.handler.handleMessage({
      type: 'message',
      user: 'U0BJBDGTJUD',
      text: payload.text,
      channel: 'D0MOCKDM01',
      channel_type: 'im',
      ts: '1700000000.001400',
    });
    await new Promise((r) => setTimeout(r, 0));
    return actors;
  }

  it('la détresse ne porte aucun identifiant Slack', async () => {
    const [row] = await actorsOf('distress');
    expect(row).toContain('"actorId":"unknown"');
    expect(row).not.toContain('U0BJBDGTJUD');
  });

  it('une salutation garde son acteur', async () => {
    const [row] = await actorsOf('bare_greeting');
    expect(row).toContain('U0BJBDGTJUD');
  });
});
