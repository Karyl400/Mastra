import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const SELF = 'tests/unit/quality/cited-paths-exist.test.ts';
const CITED_PATH = /(?<![\w./-])(src|tests|scripts)\/[A-Za-z0-9_./-]+\.(?:ts|mts|js|mjs)(?![\w-])/g;

const HISTORICAL = new Set([
  'scripts/backfill-onboarding.mts ← docs/conception/onboarding.md',
  'src/features/employee/application/mappers/task-summary.mapper.ts ← docs/conception/notification.md',
  'src/shared/retry.ts ← tests/unit/security/generate-timeout.test.ts',
  'tests/unit/quality/handler-test-harness.test.ts ← tests/helpers/slack-handler.ts',
]);

function livingFiles(): string[] {
  const listed = execFileSync('git', ['ls-files', 'src', 'tests', 'scripts', 'docs/conception'], {
    encoding: 'utf8',
  });
  return listed
    .split('\n')
    .filter((file) => file && file !== SELF && !file.endsWith('baseline.json') && existsSync(file));
}

function staleCitations(): string[] {
  return livingFiles().flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(CITED_PATH)]
      .filter((match) => !existsSync(match[0]))
      .map((match) => `${match[0]} ← ${file}`),
  );
}

describe('chemins cités dans le code, les tests et la documentation de conception', () => {
  const stale = [...new Set(staleCitations())];

  it("désignent un fichier qui existe, hors mentions historiques d'un fichier supprimé", () => {
    expect(stale.filter((entry) => !HISTORICAL.has(entry))).toEqual([]);
  });

  it("n'ont aucune mention historique devenue sans objet", () => {
    expect([...HISTORICAL].filter((entry) => !stale.includes(entry))).toEqual([]);
  });
});
