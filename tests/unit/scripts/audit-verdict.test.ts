import { describe, it, expect } from 'vitest';

import { auditVerdict, blockingFindings } from '../../../scripts/security/audit-verdict';

const report = {
  vulnerabilities: {
    'shell-quote': { name: 'shell-quote', severity: 'critical' },
    hono: { name: 'hono', severity: 'moderate' },
    zod: { name: 'zod', severity: 'high' },
  },
};

describe('contrôle des vulnérabilités — cliquet', () => {
  it('ne retient que les gravités hautes et critiques', () => {
    expect(blockingFindings(report)).toEqual(['shell-quote', 'zod']);
  });

  it('un avis accepté et toujours présent ne bloque pas', () => {
    expect(auditVerdict(['zod'], ['zod'])).toEqual({ fresh: [], stale: [] });
  });

  it('une vulnérabilité nouvelle bloque', () => {
    expect(auditVerdict(['zod', 'undici'], ['zod']).fresh).toEqual(['undici']);
  });

  it('un avis accepté qui ne s’applique plus doit sortir de la liste', () => {
    expect(auditVerdict([], ['zod']).stale).toEqual(['zod']);
  });

  it('un rapport vide ne lève pas', () => {
    expect(blockingFindings({})).toEqual([]);
  });
});
