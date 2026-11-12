export interface AuditReport {
  readonly vulnerabilities?: Readonly<Record<string, { name: string; severity: string }>>;
}

export interface AuditVerdict {
  readonly fresh: string[];
  readonly stale: string[];
}

const BLOCKING: ReadonlySet<string> = new Set(['high', 'critical']);

export function blockingFindings(report: AuditReport): string[] {
  return Object.values(report.vulnerabilities ?? {})
    .filter((finding) => BLOCKING.has(finding.severity))
    .map((finding) => finding.name)
    .sort();
}

export function auditVerdict(found: readonly string[], accepted: readonly string[]): AuditVerdict {
  const present = new Set(found);
  const known = new Set(accepted);
  return {
    fresh: found.filter((name) => !known.has(name)),
    stale: accepted.filter((name) => !present.has(name)),
  };
}
