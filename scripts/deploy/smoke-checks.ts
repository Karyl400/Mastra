/* eslint-disable sonarjs/no-os-command-from-path -- outil de poste : la CLI `vercel` du développeur, arguments passés sans shell */
import { execFileSync } from 'node:child_process';

export interface SmokeCheck {
  readonly name: string;
  readonly path: string;
  readonly method: 'GET' | 'POST';
  readonly expected: number;
}

export const SMOKE_CHECKS: readonly SmokeCheck[] = [
  { name: 'le serveur répond', path: '/health', method: 'GET', expected: 200 },
  {
    name: 'la page de supervision est servie',
    path: '/observability',
    method: 'GET',
    expected: 200,
  },
  {
    name: "la route à jeton refuse sans jeton (le graphe applicatif s'est chargé)",
    path: '/observability/signals',
    method: 'GET',
    expected: 401,
  },
  {
    name: 'Slack non signé est refusé',
    path: '/slack/events',
    method: 'POST',
    expected: 401,
  },
];

function curlArgs(check: SmokeCheck): string[] {
  const base = ['-s', '-o', '/dev/null', '-w', '%{http_code}', '-X', check.method];
  return check.method === 'POST'
    ? [...base, '-H', 'content-type: application/json', '-d', '{}']
    : base;
}

export function statusThroughVercel(deployment: string, check: SmokeCheck): number {
  const out = execFileSync(
    'npx',
    ['vercel', 'curl', check.path, '--deployment', deployment, '--yes', '--', ...curlArgs(check)],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  return Number(/(\d{3})\s*$/.exec(out.trim())?.[1] ?? 0);
}

export async function statusOnDomain(origin: string, check: SmokeCheck): Promise<number> {
  const response = await fetch(new URL(check.path, origin), {
    method: check.method,
    redirect: 'manual',
    headers: check.method === 'POST' ? { 'content-type': 'application/json' } : {},
    body: check.method === 'POST' ? '{}' : undefined,
  });
  return response.status;
}
