import { WEB_SEARCH_PATTERN, webSearchEnabled } from '../../../../../shared/agent-capabilities';
import { MISSION_PATTERN, missionsEnabled } from '../../../../../shared/assistant/mission-trigger';
import type { RouteExplanation } from '../agent-routing';

export function routeAssistantIntent(lowerText: string): RouteExplanation | undefined {
  if (missionsEnabled() && MISSION_PATTERN.test(lowerText)) {
    return { agentId: 'missionAgent', tier: 'escape', requiredTool: 'startMission' };
  }
  if (webSearchEnabled() && WEB_SEARCH_PATTERN.test(lowerText)) {
    return { agentId: 'researchAgent', tier: 'escape', requiredTool: 'searchWeb' };
  }
  return undefined;
}
