import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { countCaptured } from '../agent/lib/mail-capture';
import { resetRunGuard } from '../../../shared/run-guard';
import { sendInterview } from '../agent/lib/send-interview';

const NOW = new Date('2026-11-20T10:00:00Z');
const INPUT = {
  candidateEmail: 'marie.test@exemple.com',
  startsAt: '2026-11-26T15:00:00+01:00',
  position: 'designer',
};
let dir = '';

beforeEach(async () => {
  resetRunGuard();
  dir = await mkdtemp(join(tmpdir(), 'eve-capture-'));
  process.env.PROTOTYPE_CAPTURE_DIR = dir;
});

describe("exécution après accord : capturer une fois, ne rien renvoyer au modèle d'inutile", () => {
  it('capture un email rendu par le gabarit et ne rend pas le corps', async () => {
    const out = await sendInterview(
      INPUT,
      { sessionId: 's1', callId: 'c1', principalId: 'proto-manager' },
      NOW,
    );
    expect(out).toEqual({
      status: 'sent',
      recipient: INPUT.candidateEmail,
      whenLabel: expect.any(String),
    });
    const [file] = await readdir(dir);
    const mail = JSON.parse(await readFile(join(dir, file!), 'utf8'));
    expect(mail.to).toBe(INPUT.candidateEmail);
    expect(mail.body).toContain('designer');
  });

  it('ne capture pas deux fois pour le même appel', async () => {
    await sendInterview(
      INPUT,
      { sessionId: 's1', callId: 'c1', principalId: 'proto-manager' },
      NOW,
    );
    const second = await sendInterview(
      INPUT,
      { sessionId: 's1', callId: 'c1', principalId: 'proto-manager' },
      NOW,
    );
    expect(second).toMatchObject({ status: 'refused', reason: 'already_sent' });
    expect(await countCaptured(dir)).toBe(1);
  });

  it('deux appels distincts dans la même session capturent deux fois', async () => {
    await sendInterview(
      INPUT,
      { sessionId: 's1', callId: 'c1', principalId: 'proto-manager' },
      NOW,
    );
    const second = await sendInterview(
      INPUT,
      { sessionId: 's1', callId: 'c2', principalId: 'proto-manager' },
      NOW,
    );
    expect(second).toMatchObject({ status: 'sent' });
    expect(await countCaptured(dir)).toBe(2);
  });

  it('un refus ne consomme pas la clé', async () => {
    const late = new Date('2026-11-27T10:00:00Z');
    const refused = await sendInterview(
      INPUT,
      { sessionId: 's3', callId: 'c1', principalId: 'proto-manager' },
      late,
    );
    expect(refused).toMatchObject({ status: 'refused', reason: 'date_in_past' });
    const retry = await sendInterview(
      INPUT,
      { sessionId: 's3', callId: 'c1', principalId: 'proto-manager' },
      NOW,
    );
    expect(retry).toMatchObject({ status: 'sent' });
    expect(await countCaptured(dir)).toBe(1);
  });

  it('un échec de capture libère la clé', async () => {
    const file = join(dir, 'regular-file');
    await writeFile(file, 'x');
    process.env.PROTOTYPE_CAPTURE_DIR = join(file, 'sub');
    await expect(
      sendInterview(INPUT, { sessionId: 's4', callId: 'c1', principalId: 'proto-manager' }, NOW),
    ).rejects.toThrow();
    process.env.PROTOTYPE_CAPTURE_DIR = dir;
    const retry = await sendInterview(
      INPUT,
      { sessionId: 's4', callId: 'c1', principalId: 'proto-manager' },
      NOW,
    );
    expect(retry).toMatchObject({ status: 'sent' });
  });

  it("revérifie la date à l'exécution (accord arrivé trop tard)", async () => {
    const late = new Date('2026-11-27T10:00:00Z');
    const out = await sendInterview(
      INPUT,
      { sessionId: 's2', callId: 'c1', principalId: 'proto-manager' },
      late,
    );
    expect(out).toMatchObject({ status: 'refused', reason: 'date_in_past' });
    expect(await countCaptured(dir)).toBe(0);
  });

  it("n'importe aucun transport réseau", async () => {
    const source = await readFile(new URL('../agent/lib/mail-capture.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/nodemailer|node:net|node:https?|fetch\(/);
  });
});

describe("recontrôle du demandeur à l'exécution", () => {
  it('refuse un envoi si le demandeur est un employé, sans consommer la clé', async () => {
    resetRunGuard();
    const run = { sessionId: 'sx', callId: 'cx', principalId: 'proto-employee' };
    const out = await sendInterview(INPUT, run, NOW);
    expect(out.status).toBe('refused');
  });
});
