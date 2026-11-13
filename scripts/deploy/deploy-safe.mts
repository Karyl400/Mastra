/* eslint-disable sonarjs/no-os-command-from-path -- outil de poste : la CLI `vercel` du développeur, arguments passés sans shell */
import { execFileSync } from 'node:child_process';

import { SMOKE_CHECKS, statusOnDomain, statusThroughVercel } from './smoke-checks';

const PRODUCTION_ORIGIN = process.env.PRODUCTION_ORIGIN ?? 'https://mastra-71ya.vercel.app';

function vercel(args: readonly string[]): string {
  return execFileSync('npx', ['vercel', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
}

function stagedDeployment(): string {
  const out = vercel(['deploy', '--prod', '--skip-domain', '--yes']);
  const url = out
    .split('\n')
    .reverse()
    .find((line) => line.startsWith('https://'));
  if (!url) {
    throw new Error('Aucune URL de déploiement rendue par `vercel deploy`.');
  }
  return url;
}

function failures(probe: (check: (typeof SMOKE_CHECKS)[number]) => number): string[] {
  return SMOKE_CHECKS.flatMap((check) => {
    const status = probe(check);
    console.log(
      `  ${status === check.expected ? 'ok' : 'ÉCHEC'}  ${check.name} — ${check.path} → ${status} (attendu ${check.expected})`,
    );
    return status === check.expected ? [] : [check.name];
  });
}

async function domainFailures(): Promise<string[]> {
  const statuses = await Promise.all(
    SMOKE_CHECKS.map((check) => statusOnDomain(PRODUCTION_ORIGIN, check)),
  );
  return failures((check) => statuses[SMOKE_CHECKS.indexOf(check)] ?? 0);
}

async function main(): Promise<void> {
  console.log('1. Déploiement de production SANS le domaine…');
  const url = stagedDeployment();
  console.log(`2. Sondes sur ${url} :`);
  if (failures((check) => statusThroughVercel(url, check)).length > 0) {
    console.error('Déploiement NON promu : la production reste sur la version précédente.');
    process.exit(1);
  }
  console.log('3. Promotion…');
  vercel(['promote', url, '--yes']);
  console.log(`4. Sondes sur le domaine ${PRODUCTION_ORIGIN} :`);
  if ((await domainFailures()).length > 0) {
    console.error(`Le domaine échoue après promotion : \`npx vercel rollback\` puis analyser.`);
    process.exit(1);
  }
  console.log('Déploiement promu et vérifié sur le domaine de production.');
}

await main();
