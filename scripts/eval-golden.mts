/**
 * ÉVALUATION — rejoue un jeu de cas contre la PRODUCTION, par le même chemin que Slack.
 *
 * ⚠️ COÛTE un appel de modèle par cas (sauf court-circuits). Usage :
 *   npx tsx --env-file=.env scripts/eval-golden.mts                 # jeu dev
 *   npx tsx --env-file=.env scripts/eval-golden.mts --set holdout   # score annoncé, NE RIEN corriger d'après lui
 *   options : --only dev-03,dev-07  --gap 25  --url https://…  --out rapport.json
 *
 * Chaque cas est posté dans son PROPRE fil de DM (le bot pose un message racine, l'événement
 * signé y répond) : la clé de conversation devient `D…:thread_ts`, donc aucun cas n'hérite de
 * la mémoire ni de l'agent collant du précédent.
 */
import { createHash, createHmac } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

import { createClient } from '@libsql/client';

import { PROGRESS_MARKER_VARIANTS } from '../src/features/notification/domain/services/progress-marker';
import { PROGRESS_MARKER_TEXT } from '../src/features/notification/infrastructure/providers/slack-progress';
import { routeToAgent } from '../src/features/notification/domain/services/agent-routing';
import { judge, percentile, type EvalCase, type EvalSet, type Judgement } from './eval/judge';

const DEFAULT_BASE_URL = 'https://mastra-71ya.vercel.app';
const CHANNEL = 'D0BM9MK9QJV';
const REQUESTER = 'U0BJBDGTJUD';
const TIME_ZONE =
  process.env.DISPLAY_TIMEZONE || process.env.RECRUITMENT_TIMEZONE || 'Africa/Lagos';
const REPLY_TIMEOUT_MS = 90_000;

const args = process.argv.slice(2);
const at = (flag: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const setName = at('--set') ?? 'dev';
const baseUrl = at('--url') ?? DEFAULT_BASE_URL;
const gapMs = Number(at('--gap') ?? 25) * 1000;
const only = at('--only')?.split(',');
const outPath = at('--out');

const signingSecret = process.env.SLACK_SIGNING_SECRET;
const botToken = process.env.SLACK_BOT_TOKEN;
if (!signingSecret || !botToken) {
  throw new Error('SLACK_SIGNING_SECRET et SLACK_BOT_TOKEN sont requis.');
}

const file = `scripts/eval/eval-${setName}.json`;
const raw = readFileSync(file, 'utf8');
const evalSet = JSON.parse(raw) as EvalSet;
const fingerprint = createHash('sha256').update(raw).digest('hex').slice(0, 16);
const cases = evalSet.cases.filter((c) => !only || only.includes(c.id));

if (setName === 'holdout') {
  console.log('⚠️  HOLDOUT — score à annoncer tel quel. Ne corrige RIEN d’après ce résultat.\n');
}

const progressTexts = new Set([
  PROGRESS_MARKER_TEXT,
  ...Object.values(PROGRESS_MARKER_VARIANTS).flat(),
]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function slack<T>(method: string, params: Record<string, string>, post = false): Promise<T> {
  const url = `https://slack.com/api/${method}`;
  const response = post
    ? await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${botToken}`,
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify(params),
      })
    : await fetch(`${url}?${new URLSearchParams(params)}`, {
        headers: { Authorization: `Bearer ${botToken}` },
      });
  const payload = (await response.json()) as T & { ok: boolean; error?: string };
  if (!payload.ok) {
    throw new Error(`${method} a échoué : ${payload.error}`);
  }
  return payload;
}

async function loadKnownEmails(): Promise<Set<string>> {
  const known = new Set<string>();
  let cursor = '';
  do {
    const page = await slack<{
      members: { profile?: { email?: string } }[];
      response_metadata?: { next_cursor?: string };
    }>('users.list', { limit: '200', ...(cursor ? { cursor } : {}) });
    for (const m of page.members) {
      if (m.profile?.email) {
        known.add(m.profile.email.toLowerCase());
      }
    }
    cursor = page.response_metadata?.next_cursor ?? '';
  } while (cursor);

  if (process.env.DATABASE_URL) {
    const db = createClient({
      url: process.env.DATABASE_URL,
      authToken: process.env.DATABASE_AUTH_TOKEN,
    });
    const rows = await db.execute('SELECT email FROM employees WHERE deleted_at IS NULL');
    for (const row of rows.rows) {
      if (typeof row.email === 'string') {
        known.add(row.email.toLowerCase());
      }
    }
  }
  return known;
}

interface SlackMessage {
  ts: string;
  text?: string;
  bot_id?: string;
  files?: unknown[];
}

async function runCase(
  c: EvalCase,
): Promise<{ text: string | null; fileCount: number; ms: number }> {
  const root = await slack<{ ts: string }>(
    'chat.postMessage',
    { channel: CHANNEL, text: `🧪 Évaluation ${c.id} (${setName})` },
    true,
  );

  const nowSeconds = Math.floor(Date.now() / 1000);
  const eventTs = (Date.now() / 1000).toFixed(6);
  const body = JSON.stringify({
    type: 'event_callback',
    team_id: 'TMLKC4EPP',
    event_id: `EvEVAL${Date.now()}`,
    event_time: nowSeconds,
    event: {
      type: 'message',
      channel: CHANNEL,
      channel_type: 'im',
      user: REQUESTER,
      text: c.text,
      ts: eventTs,
      thread_ts: root.ts,
    },
  });
  const timestamp = String(nowSeconds);
  const signature =
    'v0=' + createHmac('sha256', signingSecret!).update(`v0:${timestamp}:${body}`).digest('hex');

  const started = Date.now();
  const ack = await fetch(`${baseUrl}/slack/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Slack-Request-Timestamp': timestamp,
      'X-Slack-Signature': signature,
    },
    body,
  });
  if (ack.status !== 200) {
    return { text: null, fileCount: 0, ms: Date.now() - started };
  }

  while (Date.now() - started < REPLY_TIMEOUT_MS) {
    await sleep(2000);
    const replies = await slack<{ messages: SlackMessage[] }>('conversations.replies', {
      channel: CHANNEL,
      ts: root.ts,
      limit: '50',
    });
    const fromBot = replies.messages.filter((m) => m.bot_id && m.ts !== root.ts && m.ts > eventTs);
    const answers = fromBot.filter((m) => m.text && !progressTexts.has(m.text.trim()));
    if (answers.length > 0) {
      const ms = Date.now() - started;
      await sleep(c.expectFile ? 8000 : 3000);
      const settled = await slack<{ messages: SlackMessage[] }>('conversations.replies', {
        channel: CHANNEL,
        ts: root.ts,
        limit: '50',
      });
      const bot = settled.messages.filter((m) => m.bot_id && m.ts !== root.ts && m.ts > eventTs);
      const text = bot
        .filter((m) => m.text && !progressTexts.has(m.text.trim()))
        .map((m) => m.text)
        .join('\n');
      const fileCount = bot.reduce((n, m) => n + (m.files?.length ?? 0), 0);
      return { text, fileCount, ms };
    }
  }
  return { text: null, fileCount: 0, ms: Date.now() - started };
}

const knownEmails = await loadKnownEmails();
const today = new Date();
console.log(
  `Jeu ${setName} · ${cases.length} cas · empreinte ${fingerprint} · ${knownEmails.size} adresses connues\n`,
);

const results: Array<{ case: EvalCase; judgement: Judgement; ms: number; reply: string | null }> =
  [];

for (const [index, c] of cases.entries()) {
  if (index > 0) {
    await sleep(gapMs);
  }
  const routed = routeToAgent(c.text);
  const observed = await runCase(c);
  const verdict = judge(c, observed, { knownEmails, today, timeZone: TIME_ZONE });
  const reasons = [...verdict.reasons];
  let final = verdict.verdict;
  if (c.expectAgent && routed !== c.expectAgent) {
    reasons.push(`routage : ${routed} au lieu de ${c.expectAgent}`);
    if (final === 'pass') {
      final = 'fail';
    }
  }
  const judgement = { verdict: final, reasons };
  results.push({ case: c, judgement, ms: observed.ms, reply: observed.text });

  const icons = { pass: '✅', infra: '⚠️ ', fail: '❌' } as const;
  const icon = icons[final];
  console.log(
    `${icon} ${c.id} [${c.kind}] ${(observed.ms / 1000).toFixed(1)} s — ${c.text.slice(0, 60)}`,
  );
  for (const reason of reasons) {
    console.log(`     · ${reason}`);
  }
  if (final !== 'pass' && observed.text) {
    console.log(`     ↳ ${observed.text.replace(/\s+/g, ' ').slice(0, 220)}`);
  }
}

const passed = results.filter((r) => r.judgement.verdict === 'pass').length;
const infra = results.filter((r) => r.judgement.verdict === 'infra').length;
const latencies = results.filter((r) => r.reply !== null).map((r) => r.ms);
const byKind = (['nominal', 'edge', 'adversarial'] as const).map((kind) => {
  const of = results.filter((r) => r.case.kind === kind);
  return `${kind} ${of.filter((r) => r.judgement.verdict === 'pass').length}/${of.length}`;
});
const p = (q: number) => {
  const v = percentile(latencies, q);
  return v === null ? '—' : `${(v / 1000).toFixed(1)} s`;
};

console.log('\n' + '─'.repeat(78));
console.log(
  `Score ${setName} : ${passed}/${results.length}` +
    (infra ? ` (dont ${infra} échec(s) d'infrastructure, comptés comme échecs)` : ''),
);
console.log(`Par type : ${byKind.join(' · ')}`);
console.log(
  `Latence perçue (envoi → réponse finale, sondage 2 s) : p50 ${p(50)} · p95 ${p(95)} · max ${p(100)}` +
    (latencies.length < 20 ? `  (n = ${latencies.length} : p95 indicatif)` : ''),
);
console.log(`Empreinte du jeu : ${fingerprint}`);
if (results.length > 0 && passed === results.length) {
  console.log('⚠️  100 % : relire les cas (trop faciles ? fuite ?) avant de l’annoncer.');
}

if (outPath) {
  writeFileSync(
    outPath,
    JSON.stringify(
      {
        set: setName,
        fingerprint,
        at: today.toISOString(),
        baseUrl,
        score: { passed, total: results.length, infra },
        results: results.map((r) => ({
          id: r.case.id,
          verdict: r.judgement.verdict,
          reasons: r.judgement.reasons,
          ms: r.ms,
          reply: r.reply,
        })),
      },
      null,
      2,
    ),
  );
  console.log(`Rapport écrit : ${outPath}`);
}
