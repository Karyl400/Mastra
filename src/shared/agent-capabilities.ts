import type { ToolEffect } from './agent-runtime/ports/tool-spec';

export const AGENT_TOOLS: Readonly<Record<string, readonly string[]>> = {
  onboardingOrchestrator: [
    'findEmployeeByEmail',
    'findPersonByName',
    'getEmployeeProfile',
    'updateOnboardingStatus',
    'generateDocument',
    'findExpertise',
    'inviteToChannel',
  ],
  notificationAgent: [
    'findEmployeeByEmail',
    'findPersonByName',
    'sendNotification',
    'scheduleReminder',
    'getNotificationHistory',
    'getEmployeeProfile',
    'findExpertise',
  ],
  knowledgeAgent: [
    'searchKnowledge',
    'getUserConversations',
    'getChannelHistory',
    'listChannels',
    'findExpertise',
    'findPersonByName',
  ],
  recruitmentAgent: [
    'scheduleCandidateInterview',
    'cancelCandidateInterview',
    'rescheduleCandidateInterview',
    'offerInterviewSlots',
  ],
  documentReaderAgent: ['readAttachment'],
  researchAgent: ['searchWeb'],
  missionAgent: ['startMission', 'missionStatus', 'cancelMission'],
};

export type { ToolEffect };

export const TOOL_EFFECTS: Readonly<Record<string, ToolEffect>> = {
  findEmployeeByEmail: 'read',
  findPersonByName: 'read',
  getEmployeeProfile: 'read',
  findExpertise: 'read',
  getChannelHistory: 'read',
  listChannels: 'read',
  getUserConversations: 'read',
  searchKnowledge: 'read',
  getNotificationHistory: 'read',
  readAttachment: 'read',
  searchWeb: 'read',
  missionStatus: 'read',
  startMission: 'write-internal',
  cancelMission: 'write-internal',

  generateDocument: 'write-external',
  sendNotification: 'write-external',
  scheduleReminder: 'write-internal',
  updateOnboardingStatus: 'write-internal',
  scheduleCandidateInterview: 'write-internal',
  cancelCandidateInterview: 'write-internal',
  rescheduleCandidateInterview: 'write-internal',
  offerInterviewSlots: 'write-internal',
  inviteToChannel: 'write-external',
};

export function agentHasTool(agentId: string, toolName: string): boolean {
  if (!Object.hasOwn(AGENT_TOOLS, agentId)) {
    return false;
  }
  return AGENT_TOOLS[agentId].includes(toolName);
}

export function allWiredTools(): readonly string[] {
  return [...new Set(Object.values(AGENT_TOOLS).flat())].sort();
}

export function toolsWithEffect(effect: ToolEffect | 'write'): readonly string[] {
  return allWiredTools().filter((name) => {
    const declared = TOOL_EFFECTS[name];
    return effect === 'write' ? declared !== undefined && declared !== 'read' : declared === effect;
  });
}

export function isActingTool(toolName: string): boolean {
  return TOOL_EFFECTS[toolName] !== 'read';
}

export function webSearchEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.WEB_SEARCH === 'on' && Boolean(env.SEARXNG_URL);
}

export const WEB_SEARCH_PATTERN =
  /(?<!\p{L})(?:(?:sur|via)\s+(?:le\s+(?:web|net)|internet|google)|recherche\s+(?:web|internet))(?!\p{L})/u;
