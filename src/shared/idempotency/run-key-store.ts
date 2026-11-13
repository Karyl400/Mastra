import { errorMessage } from '../errors';
import { logger } from '../logger';

export interface RunKeyStore {
  find(key: string, at: number): Promise<string | undefined>;
  save(key: string, value: string, at: number, expiresAt: number): Promise<void>;
}

let sharedStore: RunKeyStore | undefined;

export function setRunKeyStore(store: RunKeyStore | undefined): void {
  sharedStore = store;
}

export async function recallRunKey(key: string, at: number): Promise<unknown> {
  if (!sharedStore) {
    return undefined;
  }
  try {
    const raw = await sharedStore.find(key, at);
    return raw === undefined ? undefined : JSON.parse(raw);
  } catch (error) {
    logger.warn('Registre des exécutions d’outils illisible : repli sur la mémoire de l’instance', {
      error: errorMessage(error),
    });
    return undefined;
  }
}

export async function keepRunKey(
  key: string,
  value: unknown,
  at: number,
  expiresAt: number,
): Promise<void> {
  if (!sharedStore) {
    return;
  }
  try {
    await sharedStore.save(key, JSON.stringify(value), at, expiresAt);
  } catch (error) {
    logger.warn('Registre des exécutions d’outils non écrit : la garde reste locale à l’instance', {
      error: errorMessage(error),
    });
  }
}
