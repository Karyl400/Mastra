import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
import { Mastra } from '@mastra/core';
import { LibSQLStore } from '@mastra/libsql';
import { VercelDeployer } from '@mastra/deployer-vercel';

import { makeOnboardingOrchestrator } from '../features/onboarding/application/agents/onboarding-orchestrator';
import { makeNotificationAgent } from '../features/notification/application/agents/notification-agent';
import { makeKnowledgeAgent } from '../features/knowledge/application/agents/knowledge-agent';
import { makeRecruitmentAgent } from '../features/recruitment/application/agents/recruitment-agent';
import { makeDocumentReaderAgent } from '../features/attachment/application/agents/document-reader-agent';
import { createEmployeeOnboardingWorkflow } from '../features/onboarding/application/workflows/employee-onboarding';
import { makeDirectorySync } from '../features/directory/application/services/directory-sync.service';
import { makeChannelCoverage } from '../features/directory/application/services/channel-coverage.service';
import { createMastraAgent } from '../infrastructure/agent-runtimes/mastra/mastra-agent';
import { buildRuntimeDependencies } from './runtime-dependencies';
import { buildAgentTools } from './agent-tools';
import { buildAttachmentTools } from './attachment-tools';
import { runBootChecks } from './boot-checks';

import { slackEventsRoute, slackEventsWorkRoute } from '../api/slack-events.route';
import { dashboardMetricsRoute, dashboardPageRoute } from '../api/dashboard.route';
import { observabilityPageRoute, observabilitySignalsRoute } from '../api/observability.route';
import { remindersDispatchRoute } from '../api/reminders-dispatch.route';
import { onboardingVideoRoute } from '../features/onboarding/infrastructure/handlers/onboarding-video.route';
import {
  slackInteractionsRoute,
  slackInteractionsWorkRoute,
} from '../api/slack-interactions.route';
import { createApiAuthConfig } from '../shared/security/api-auth';
import { createCallerErrorMiddleware } from '../shared/security/caller-error-mapping';
import { createToolExecutionGuard } from '../shared/security/tool-execution-guard';
import { createRequestContextGuard } from '../shared/security/request-context-guard';
import { createSecurityHeadersMiddleware } from '../shared/security/http-headers';
import { createAgentApiGuard } from '../shared/security/agent-api-guard';
import { logger } from '../shared/logger';

const databaseUrl = runBootChecks();
const deps = buildRuntimeDependencies();

export const directorySync = makeDirectorySync({
  source: deps.slackMemberSource,
  repository: deps.directoryRepo,
  employees: deps.employeeRepo,
});
export const channelCoverage = makeChannelCoverage({
  source: deps.slackChannelAccess,
  inventory: deps.channelInventoryRepo,
});

const {
  findEmployeeByEmail,
  findPersonByName,
  getEmployeeProfile,
  updateOnboardingStatus,
  generateDocument,
  sendNotification,
  scheduleReminder,
  getNotificationHistory,
  findExpertise,
  getUserConversations,
  getChannelHistory,
  searchKnowledge,
  listChannels,
  scheduleCandidateInterview,
  cancelCandidateInterview,
  rescheduleCandidateInterview,
  inviteToChannel,
} = buildAgentTools(deps);

const onboardingOrchestrator = makeOnboardingOrchestrator({
  findEmployeeByEmail,
  findPersonByName,
  getEmployeeProfile,
  updateOnboardingStatus,
  generateDocument,
  findExpertise,
  inviteToChannel,
});
const notificationAgent = makeNotificationAgent({
  findEmployeeByEmail,
  findPersonByName,
  sendNotification,
  scheduleReminder,
  getNotificationHistory,
  getEmployeeProfile,
  findExpertise,
});
const knowledgeAgent = makeKnowledgeAgent({
  searchKnowledge,
  getUserConversations,
  getChannelHistory,
  listChannels,
  findExpertise,
  findPersonByName,
});

const recruitmentAgent = makeRecruitmentAgent({
  scheduleCandidateInterview,
  cancelCandidateInterview,
  rescheduleCandidateInterview,
});
const { readAttachment } = buildAttachmentTools();
const documentReaderAgent = makeDocumentReaderAgent({ readAttachment });

const employeeOnboardingWorkflow = createEmployeeOnboardingWorkflow({
  employeeRepo: deps.employeeRepo,
  onboardingRepo: deps.onboardingRepo,
  notificationRepo: deps.notificationRepo,
  emailProvider: deps.emailProvider,
  slackProvider: deps.slackWorkspace,
});

export const mastra = new Mastra({
  deployer: process.env.DEPLOY_TARGET === 'node' ? undefined : new VercelDeployer(),
  agents: {
    onboardingOrchestrator: createMastraAgent(onboardingOrchestrator),
    notificationAgent: createMastraAgent(notificationAgent),
    knowledgeAgent: createMastraAgent(knowledgeAgent),
    recruitmentAgent: createMastraAgent(recruitmentAgent),
    documentReaderAgent: createMastraAgent(documentReaderAgent),
  },
  workflows: {
    employeeOnboardingWorkflow,
  },
  storage: new LibSQLStore({
    id: 'mastra-store',
    url: databaseUrl,
    authToken: process.env.DATABASE_AUTH_TOKEN,
  }),
  server: {
    apiRoutes: [
      slackEventsRoute,
      slackEventsWorkRoute,
      remindersDispatchRoute,
      slackInteractionsRoute,
      slackInteractionsWorkRoute,
      dashboardPageRoute,
      dashboardMetricsRoute,
      observabilityPageRoute,
      observabilitySignalsRoute,
      onboardingVideoRoute,
    ],
    middleware: [
      { path: '*', handler: createSecurityHeadersMiddleware() },
      {
        path: '/api/*',
        handler: createToolExecutionGuard({
          onReject: (path) => logger.error("Exécution d'outil par HTTP refusée", { path }),
        }),
      },
      {
        path: '/api/*',
        handler: createRequestContextGuard({
          onReject: (keys) =>
            logger.error('requestContext forgé refusé sur /api/*', { keys: keys.join(',') }),
        }),
      },
      {
        path: '/api/*',
        handler: createAgentApiGuard({
          onRefused: (types) =>
            logger.error("Tentative d'extraction du prompt refusée sur /api/agents", {
              types: types.join(','),
            }),
          onRedacted: (what) =>
            logger.warn('Fuite de configuration rédigée sur /api/agents', { what }),
        }),
      },
      {
        path: '/api/*',
        handler: createCallerErrorMiddleware({
          onRemap: (message) => logger.info('Caller error requalifiée 500→400', { message }),
        }),
      },
    ],
    cors: { origin: [], credentials: false },
    auth: createApiAuthConfig({
      onMisconfigured: (message) => logger.error(message),
    }),
  },
});
