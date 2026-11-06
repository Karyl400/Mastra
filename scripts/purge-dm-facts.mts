/**
 * PURGE DES FAITS TIRÉS D'UN DM — À BLANC PAR DÉFAUT.
 *
 * Décision du 2026-10 : un fait ne conserve pas la règle d'accès de sa source, donc un DM n'est
 * plus jamais distillé en fait (`knowledge-ingestion.service.ts`). Les faits déjà écrits AVANT
 * cette décision restent en base et ressortiraient à la première recherche : ce script les liste,
 * et ne les supprime qu'avec `--apply`.
 *
 * Usage :
 *   npx tsx --env-file=.env scripts/purge-dm-facts.mts                  # à blanc : liste
 *   npx tsx --env-file=.env scripts/purge-dm-facts.mts --list-all       # + les autres faits
 *   npx tsx --env-file=.env scripts/purge-dm-facts.mts --id <id> …      # + faits désignés à la main
 *   npx tsx --env-file=.env scripts/purge-dm-facts.mts --apply          # ⚠️ SUPPRIME (irréversible)
 *
 * `--apply` écrit d'abord une sauvegarde JSON dans `data/backups/`, supprime dans une
 * transaction, puis RECOMPTE : le script échoue si un fait de DM subsiste.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import { createClient } from '@libsql/client';

import { isDirectMessageChannel } from '../src/features/knowledge/domain/ports/message-archive.repository';
import { makeDbExec } from './lib/resilient-db';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const listAll = args.includes('--list-all');
const explicitIds = args.flatMap((arg, i) => (args[i - 1] === '--id' ? [arg] : []));

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL manquant.');
}

const db = createClient({
  url: process.env.DATABASE_URL,
  authToken: process.env.DATABASE_AUTH_TOKEN,
});
const dbExec = makeDbExec(db);

interface FactRow {
  id: string;
  channel_id: string;
  kind: string;
  summary: string;
  posted_at: number;
}

const rows = (await dbExec('SELECT id, channel_id, kind, summary, posted_at FROM knowledge_facts'))
  .rows as unknown as FactRow[];

const fromDm = rows.filter((row) => isDirectMessageChannel(String(row.channel_id)));
const designated = rows.filter(
  (row) => explicitIds.includes(String(row.id)) && !fromDm.includes(row),
);
const unknownIds = explicitIds.filter((id) => !rows.some((row) => String(row.id) === id));
const targets = [...fromDm, ...designated];

const show = (row: FactRow) =>
  `  ${String(row.id).padEnd(32)} ${String(row.kind).padEnd(10)} ` +
  `${new Date(Number(row.posted_at)).toISOString().slice(0, 10)}  « ${String(row.summary).slice(0, 50)}… »`;

console.log(`knowledge_facts : ${rows.length} fait(s) au total.\n`);
console.log(`Tirés d'un DM : ${fromDm.length}`);
fromDm.forEach((row) => console.log(show(row)));
if (designated.length > 0) {
  console.log(`\nDésignés à la main (--id) : ${designated.length}`);
  designated.forEach((row) => console.log(show(row)));
}
if (unknownIds.length > 0) {
  console.log(`\n⚠️  Identifiant(s) introuvable(s), ignoré(s) : ${unknownIds.join(', ')}`);
}
if (listAll) {
  console.log('\nAutres faits (non ciblés) :');
  rows.filter((row) => !targets.includes(row)).forEach((row) => console.log(show(row)));
}

if (!apply) {
  console.log(
    `\nÀ BLANC — rien n'a été supprimé. ${targets.length} fait(s) seraient supprimés avec --apply.`,
  );
  process.exit(0);
}

if (targets.length === 0) {
  console.log('\nRien à supprimer.');
  process.exit(0);
}

mkdirSync('data/backups', { recursive: true });
const backupPath = `data/backups/knowledge-facts-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
writeFileSync(backupPath, JSON.stringify(targets, null, 2));
console.log(`\nSauvegarde écrite : ${backupPath}`);

const placeholders = targets.map(() => '?').join(', ');
await db.batch(
  [
    {
      sql: `DELETE FROM knowledge_facts WHERE id IN (${placeholders})`,
      args: targets.map((row) => String(row.id)),
    },
  ],
  'write',
);

const after = (await dbExec('SELECT id, channel_id FROM knowledge_facts')).rows as unknown as Pick<
  FactRow,
  'id' | 'channel_id'
>[];
const dmLeft = after.filter((row) => isDirectMessageChannel(String(row.channel_id))).length;
const designatedLeft = after.filter((row) => explicitIds.includes(String(row.id))).length;

console.log(`Supprimé(s) : ${rows.length - after.length}. Restant(s) : ${after.length}.`);
if (dmLeft > 0 || designatedLeft > 0) {
  console.error(`❌ Il reste ${dmLeft} fait(s) de DM et ${designatedLeft} fait(s) désigné(s).`);
  process.exit(1);
}
console.log('✅ Plus aucun fait de DM ni fait désigné en base.');
