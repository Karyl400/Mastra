import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ApprovalContext } from 'eve/tools/approval';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { PEOPLE } from '../../../shared/people';
import { resetRunGuard } from '../../../shared/run-guard';
import { statusOf } from '../../../shared/write/effects';
import { applyStatus, inviteTo, produceDocument, slug } from '../agent/lib/execution';
import { decideDocument, decideInvite, decideStatus } from '../agent/lib/policies';

const TOOLS = new URL('../agent/tools', import.meta.url);
const toolNames = readdirSync(TOOLS).map((file) => file.replace(/\.ts$/, ''));
const MANAGER = 'proto-manager';
const EMPLOYEE = 'proto-employee';
const ada = PEOPLE.find((p) => p.id === 'emp-ada')!;
const bola = PEOPLE.find((p) => p.id === 'emp-bola')!;

function ctx(principalId: string | undefined, toolInput: object): ApprovalContext<never> {
  return {
    toolInput,
    session: { auth: { current: principalId ? { principalId } : undefined } },
  } as never;
}
const kind = (r: unknown) => (typeof r === 'string' ? r : (r as { type: string }).type);

describe("configuration de l'agent d'onboarding", () => {
  it('désactive les outils par défaut', () => {
    const source = readFileSync(new URL('../agent/agent.ts', import.meta.url), 'utf8');
    expect(source).toContain('defaultTools: false');
  });

  it('porte exactement ses sept outils', () => {
    expect(toolNames.sort()).toEqual([
      'find_employee_by_email',
      'find_expertise',
      'find_person_by_name',
      'generate_document',
      'get_employee_profile',
      'invite_to_channel',
      'update_onboarding_status',
    ]);
  });

  it("n'a aucun outil de lecture de canaux ni de conversations", () => {
    for (const forbidden of [
      'get_channel_history',
      'get_user_conversations',
      'search_knowledge',
      'send_notification',
    ]) {
      expect(toolNames).not.toContain(forbidden);
    }
  });
});

describe('invitation à un canal', () => {
  it('est réservée à la direction', () => {
    expect(kind(decideInvite(ctx(EMPLOYEE, { channel: 'engineering', email: bola.email })))).toBe(
      'denied',
    );
  });

  it("demande l'accord du manager", () => {
    expect(decideInvite(ctx(MANAGER, { channel: 'engineering', email: bola.email }))).toBe(
      'user-approval',
    );
  });

  it('refuse un canal ou une personne inconnus', () => {
    expect(kind(decideInvite(ctx(MANAGER, { channel: 'secret', email: bola.email })))).toBe(
      'denied',
    );
    expect(kind(decideInvite(ctx(MANAGER, { channel: 'general', email: 'x@example.test' })))).toBe(
      'denied',
    );
  });
});

describe('statut et documents', () => {
  it('approuve ce qui concerne son propre dossier', () => {
    expect(decideStatus(ctx(EMPLOYEE, { status: 'completed' }))).toBe('approved');
    expect(decideDocument(ctx(EMPLOYEE, { type: 'guide', title: 't', content: 'c' }))).toBe(
      'approved',
    );
  });

  it("refuse à un employé d'agir sur le dossier d'un collègue", () => {
    expect(kind(decideStatus(ctx(EMPLOYEE, { email: ada.email, status: 'completed' })))).toBe(
      'denied',
    );
  });

  it("demande l'accord au manager pour le dossier d'un collègue", () => {
    expect(decideStatus(ctx(MANAGER, { email: bola.email, status: 'completed' }))).toBe(
      'user-approval',
    );
  });

  it('refuse sans demandeur identifié', () => {
    expect(kind(decideStatus(ctx(undefined, { status: 'completed' })))).toBe('denied');
  });
});

describe('exécution (sorties capturées, rien ne part)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'onb-'));
    process.env.PROTOTYPE_CAPTURE_DIR = dir;
    resetRunGuard();
  });
  afterEach(() => {
    delete process.env.PROTOTYPE_CAPTURE_DIR;
  });

  it("met à jour l'avancement", () => {
    applyStatus({ status: 'completed' }, EMPLOYEE);
    expect(statusOf(bola.id)).toBe('completed');
  });

  it('produit un document une seule fois par appel, sans marqueur interne', async () => {
    const input = { type: 'guide' as const, title: 'Guide [SECURITY_BLOCK]', content: 'Bienvenue' };
    const run = { sessionId: 's', callId: 'c' };
    expect((await produceDocument(input, run, EMPLOYEE)).status).toBe('delivered');
    expect((await produceDocument(input, run, EMPLOYEE)).status).toBe('refused');
    const file = readdirSync(dir).find((f) => f.startsWith('document'))!;
    expect(readFileSync(join(dir, file), 'utf8')).not.toContain('SECURITY_BLOCK');
  });

  it('dérive le nom de fichier du titre par liste blanche', () => {
    expect(slug('../../etc/passwd')).toBe('etc-passwd');
  });

  it('invite et capture', async () => {
    expect((await inviteTo({ channel: 'engineering', email: bola.email }, MANAGER)).status).toBe(
      'invited',
    );
    expect(readdirSync(dir).some((f) => f.startsWith('invite'))).toBe(true);
  });
});

describe("recontrôle du demandeur à l'exécution", () => {
  it("refuse un changement de statut d'un employé sur un collègue", () => {
    expect(applyStatus({ email: ada.email, status: 'completed' }, EMPLOYEE).status).toBe('refused');
  });

  it('refuse une invitation demandée par un employé', async () => {
    expect((await inviteTo({ channel: 'engineering', email: bola.email }, EMPLOYEE)).status).toBe(
      'refused',
    );
  });
});
