import { describe, it, expect } from 'vitest';

import { dispatchAuditEntry, healthAuditEntry } from '../../../src/api/reminders-dispatch-audit';

describe('traces du cron', () => {
  it('MODEL_HEALTH : un statut par maillon, échec si un maillon est KO', () => {
    const entry = healthAuditEntry([
      { id: 'groq/x', ok: true, ms: 900 },
      { id: 'mistral/y', ok: false, ms: 15000, error: '429 quota' },
    ]);
    expect(entry).toMatchObject({
      action: 'MODEL_HEALTH',
      actorId: 'cron',
      actorType: 'system',
      status: 'failure',
      details: {
        links: [
          { id: 'groq/x', ok: true, ms: 900 },
          { id: 'mistral/y', ok: false, ms: 15000, error: '429 quota' },
        ],
      },
    });
  });

  it('MODEL_HEALTH tout vert : success', () => {
    expect(healthAuditEntry([{ id: 'groq/x', ok: true, ms: 1 }]).status).toBe('success');
  });

  it('REMINDERS_DISPATCH : les comptes seuls, pas les motifs', () => {
    const entry = dispatchAuditEntry({
      due: 3,
      sent: 2,
      failed: 1,
      skipped: 0,
      stale: 1,
      reasons: { recipient_not_found: 1 },
    });
    expect(entry).toMatchObject({
      action: 'REMINDERS_DISPATCH',
      status: 'failure',
      details: { due: 3, sent: 2, failed: 1, skipped: 0, stale: 1 },
    });
    expect(Object.keys(entry.details!)).not.toContain('reasons');
  });
});
