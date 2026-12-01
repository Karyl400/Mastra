import { healthCheck } from '../infrastructure/database/connection';
import { logger } from '../shared/logger';
import { reportMissingCriticalEnv } from '../shared/startup-env-check';

export function runBootChecks(): string {
  void healthCheck().catch((error) => {
    logger.warn('Amorçage de la connexion à la base sans succès — chaque appelant dégradera', {
      error,
    });
  });

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('CRITICAL: DATABASE_URL is required in production environment.');
  }

  reportMissingCriticalEnv(process.env, logger);
  return databaseUrl;
}
