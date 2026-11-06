import { logger } from '../../shared/logger';

export async function readOrMark<T>(
  tables: readonly string[],
  unreadable: string[],
  run: () => Promise<T[]>,
): Promise<T[]> {
  try {
    return await run();
  } catch (error) {
    for (const table of tables) {
      if (!unreadable.includes(table)) {
        unreadable.push(table);
      }
    }
    logger.warn('Métrique indisponible — lecture impossible', { tables, error });
    return [];
  }
}
