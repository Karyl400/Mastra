import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface SentNotice {
  readonly subject: string;
  readonly sentOn: string;
}

const history = new Map<string, SentNotice[]>();
const statuses = new Map<string, 'in_progress' | 'completed'>();

export function captureRoot(env: NodeJS.ProcessEnv = process.env): string {
  return env.PROTOTYPE_CAPTURE_DIR ?? join(process.cwd(), '.captured');
}

export async function captureEffect(kind: string, payload: object): Promise<string> {
  const dir = captureRoot();
  await mkdir(dir, { recursive: true });
  const file = join(dir, `${kind}-${Date.now()}-${randomUUID().slice(0, 8)}.json`);
  await writeFile(file, JSON.stringify({ kind, ...payload }, null, 2), { flag: 'wx' });
  return file;
}

export function rememberSent(personId: string, notice: SentNotice): void {
  history.set(personId, [...(history.get(personId) ?? []), notice]);
}

export function sentTo(personId: string): readonly SentNotice[] {
  return (history.get(personId) ?? []).slice(-5);
}

export function setStatus(personId: string, status: 'in_progress' | 'completed'): void {
  statuses.set(personId, status);
}

export function statusOf(personId: string): 'in_progress' | 'completed' {
  return statuses.get(personId) ?? 'in_progress';
}
