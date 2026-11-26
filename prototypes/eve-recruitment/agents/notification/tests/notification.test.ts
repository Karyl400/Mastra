import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ApprovalContext } from 'eve/tools/approval';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetRunGuard } from '../../../shared/run-guard';
import { historyFor, scheduleNotice, sendNotice } from '../agent/lib/execution';
import { decideReminder, decideSend } from '../agent/lib/policies';
import { PEOPLE } from '../../../shared/people';

const TOOLS = new URL('../agent/tools', import.meta.url);
const toolNames = readdirSync(TOOLS).map((file) => file.replace(/\.ts$/, ''));

function ctx(principalId: string | undefined, toolInput: object): ApprovalContext<never> {
  return {
    toolInput,
    session: { auth: { current: principalId ? { principalId } : undefined } },
  } as never;
}

const MANAGER = 'proto-manager';
const EMPLOYEE = 'proto-employee';
const reply = (r: unknown) => (typeof r === 'string' ? r : (r as { type: string }).type);
const ada = PEOPLE.find((p) => p.id === 'emp-ada')!;
const bola = PEOPLE.find((p) => p.id === 'emp-bola')!;
const futureDay = (): string => new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

describe("configuration de l'agent de notifications", () => {
  it('désactive les outils par défaut', () => {
    const source = readFileSync(new URL('../agent/agent.ts', import.meta.url), 'utf8');
    expect(source).toContain('defaultTools: false');
  });

  it('porte exactement ses sept outils', () => {
    expect(toolNames.sort()).toEqual([
      'find_employee_by_email',
      'find_expertise',
      'find_person_by_name',
      'get_employee_profile',
      'get_notification_history',
      'schedule_reminder',
      'send_notification',
    ]);
  });

  it("n'a aucune lecture agrégée de canaux ou de conversations", () => {
    for (const forbidden of [
      'get_channel_history',
      'get_user_conversations',
      'search_knowledge',
      'list_channels',
    ]) {
      expect(toolNames).not.toContain(forbidden);
    }
  });
});

describe("accord avant l'envoi", () => {
  it('refuse un envoi sans demandeur identifié', () => {
    expect(reply(decideSend(ctx(undefined, { recipientEmail: bola.email })))).toBe('denied');
  });

  it("refuse à un employé d'écrire à un collègue", () => {
    expect(reply(decideSend(ctx(EMPLOYEE, { recipientEmail: ada.email })))).toBe('denied');
  });

  it('refuse une adresse inconnue', () => {
    expect(reply(decideSend(ctx(MANAGER, { recipientEmail: 'inconnu@example.test' })))).toBe(
      'denied',
    );
  });

  it("demande l'accord du manager pour écrire à un collègue", () => {
    expect(decideSend(ctx(MANAGER, { recipientEmail: bola.email }))).toBe('user-approval');
  });
});

describe('rappels', () => {
  it('approuve un rappel pour soi-même, un jour futur', () => {
    expect(decideReminder(ctx(EMPLOYEE, { message: 'x', dueOn: futureDay() }))).toBe('approved');
  });

  it("demande l'accord pour un rappel destiné à un collègue", () => {
    const input = { recipientEmail: bola.email, message: 'x', dueOn: futureDay() };
    expect(decideReminder(ctx(MANAGER, input))).toBe('user-approval');
  });

  it('refuse un jour passé', () => {
    expect(reply(decideReminder(ctx(EMPLOYEE, { message: 'x', dueOn: '2020-01-01' })))).toBe(
      'denied',
    );
  });

  it('refuse à un employé de programmer un rappel pour un collègue', () => {
    const input = { recipientEmail: ada.email, message: 'x', dueOn: futureDay() };
    expect(reply(decideReminder(ctx(EMPLOYEE, input)))).toBe('denied');
  });
});

describe('exécution (sorties capturées, rien ne part)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'notif-'));
    process.env.PROTOTYPE_CAPTURE_DIR = dir;
    resetRunGuard();
  });
  afterEach(() => {
    delete process.env.PROTOTYPE_CAPTURE_DIR;
  });

  it('capture un email et ne le renvoie pas pour le même appel', async () => {
    const input = { recipientEmail: bola.email, subject: 'Bonjour', body: 'Texte' };
    const run = { sessionId: 's1', callId: 'c1', principalId: MANAGER };
    expect((await sendNotice(input, run)).status).toBe('sent');
    expect((await sendNotice(input, run)).status).toBe('refused');
    expect(readdirSync(dir).filter((f) => f.startsWith('email'))).toHaveLength(1);
  });

  it('retire un marqueur interne avant capture', async () => {
    const input = {
      recipientEmail: bola.email,
      subject: 'Objet',
      body: 'Texte [SECURITY_BLOCK] suite',
    };
    await sendNotice(input, { sessionId: 's2', callId: 'c2', principalId: MANAGER });
    const file = readdirSync(dir).find((f) => f.startsWith('email'))!;
    expect(readFileSync(join(dir, file), 'utf8')).not.toContain('SECURITY_BLOCK');
  });

  it("ne promet qu'un jour, jamais une heure", async () => {
    const result = await scheduleNotice(
      { message: 'Penser au contrat', dueOn: futureDay() },
      EMPLOYEE,
    );
    expect(result).toMatchObject({ status: 'scheduled' });
    expect(JSON.stringify(result)).toMatch(/au matin/);
  });

  it("rend l'historique sans jamais exposer le corps", async () => {
    await sendNotice(
      { recipientEmail: bola.email, subject: 'Suivi', body: 'Corps secret' },
      { sessionId: 's3', callId: 'c3', principalId: MANAGER },
    );
    expect(JSON.stringify(historyFor(bola.id))).not.toContain('Corps secret');
  });
});

describe("recontrôle du demandeur à l'exécution", () => {
  it("refuse l'envoi d'un employé vers un collègue, même si l'accord a été donné", async () => {
    resetRunGuard();
    const input = { recipientEmail: ada.email, subject: 'Objet', body: 'Texte' };
    const out = await sendNotice(input, { sessionId: 'sr', callId: 'cr', principalId: EMPLOYEE });
    expect(out.status).toBe('refused');
  });
});
