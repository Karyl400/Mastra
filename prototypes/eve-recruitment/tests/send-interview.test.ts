import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { countCaptured } from '../agent/lib/mail-capture';
import { resetRunGuard } from '../agent/lib/run-guard';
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
    const out = await sendInterview(INPUT, { sessionId: 's1', turnId: 't1' }, NOW);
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

  it('ne capture pas deux fois dans le même tour', async () => {
    await sendInterview(INPUT, { sessionId: 's1', turnId: 't1' }, NOW);
    const second = await sendInterview(INPUT, { sessionId: 's1', turnId: 't1' }, NOW);
    expect(second).toMatchObject({ status: 'refused', reason: 'already_sent' });
    expect(await countCaptured(dir)).toBe(1);
  });

  it("revérifie la date à l'exécution (accord arrivé trop tard)", async () => {
    const late = new Date('2026-11-27T10:00:00Z');
    const out = await sendInterview(INPUT, { sessionId: 's2', turnId: 't1' }, late);
    expect(out).toMatchObject({ status: 'refused', reason: 'date_in_past' });
    expect(await countCaptured(dir)).toBe(0);
  });

  it("n'importe aucun transport réseau", async () => {
    const source = await readFile(new URL('../agent/lib/mail-capture.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/nodemailer|node:net|node:https?|fetch\(/);
  });
});
