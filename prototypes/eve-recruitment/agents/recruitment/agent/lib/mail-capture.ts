import { randomUUID } from 'node:crypto';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface CapturedEmail {
  readonly to: string;
  readonly subject: string;
  readonly body: string;
  readonly capturedAt: string;
}

export function captureDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.PROTOTYPE_CAPTURE_DIR ?? join(process.cwd(), '.captured');
}

export async function captureEmail(
  mail: CapturedEmail,
  dir: string = captureDir(),
): Promise<string> {
  await mkdir(dir, { recursive: true });
  const name = `${mail.capturedAt.replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}.json`;
  const file = join(dir, name);
  await writeFile(file, JSON.stringify(mail, null, 2), { flag: 'wx' });
  return file;
}

export async function countCaptured(dir: string = captureDir()): Promise<number> {
  try {
    return (await readdir(dir)).filter((name) => name.endsWith('.json')).length;
  } catch {
    return 0;
  }
}
