import type { createAgentApiGuard } from '../shared/security/agent-api-guard';

export { createAgentApiGuard } from '../shared/security/agent-api-guard';
import { logger } from '../shared/logger';

export const agentApiGuardHooks: Parameters<typeof createAgentApiGuard>[0] = {
  onRefused: (types) =>
    logger.error("Tentative d'extraction du prompt refusée sur /api/agents", {
      types: types.join(','),
    }),
  onRedacted: (what) => logger.warn('Fuite de configuration rédigée sur /api/agents', { what }),
};
