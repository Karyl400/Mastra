import { readFileSync } from 'node:fs';

import { auditVerdict, blockingFindings, type AuditReport } from './audit-verdict';

interface AcceptedAdvisory {
  readonly name: string;
  readonly reason: string;
}

const ACCEPTED_PATH = new URL('./accepted-advisories.json', import.meta.url);

function readStdin(): string {
  return readFileSync(0, 'utf8');
}

const accepted = JSON.parse(readFileSync(ACCEPTED_PATH, 'utf8')) as AcceptedAdvisory[];
const report = JSON.parse(readStdin()) as AuditReport;
const { fresh, stale } = auditVerdict(
  blockingFindings(report),
  accepted.map((advisory) => advisory.name).sort(),
);

if (fresh.length > 0) {
  console.error(`Vulnérabilités hautes ou critiques NOUVELLES : ${fresh.join(', ')}`);
}
if (stale.length > 0) {
  console.error(
    `Avis acceptés qui ne s'appliquent plus, à retirer de la liste : ${stale.join(', ')}`,
  );
}
console.log(
  `Contrôle des vulnérabilités : ${accepted.length} avis acceptés, ${fresh.length} nouveau(x).`,
);
process.exit(fresh.length + stale.length > 0 ? 1 : 0);
