import { WebClient } from '@slack/web-api';

import { missionsEnabled } from '../shared/assistant/mission-trigger';
import { MastraRunner } from '../infrastructure/agent-runtimes/mastra/mastra-runner';
import { makeResearchAgent } from '../features/research/application/agents/research-agent';
import { makeMissionAgent } from '../features/mission/application/agents/mission-agent';
import { MissionExecutor } from '../features/mission/application/services/mission-executor';
import { makeCancelMission } from '../features/mission/application/tools/cancel-mission';
import { makeMissionStatus } from '../features/mission/application/tools/mission-status';
import { makeStartMission } from '../features/mission/application/tools/start-mission';
import {
  MISSION_MAX_CONCURRENT,
  MISSION_TIMEOUT_MS,
} from '../features/mission/domain/services/mission-policy';
import { DrizzleMissionControl } from '../features/mission/infrastructure/repositories/drizzle-mission.control';
import { DrizzleMissionQueue } from '../features/mission/infrastructure/repositories/drizzle-mission.queue';
import { DrizzleMissionStore } from '../features/mission/infrastructure/repositories/drizzle-mission.store';
import { AgentMissionRunner } from '../features/mission/infrastructure/services/agent-mission-runner';
import { SlackMissionNotifier } from '../features/mission/infrastructure/providers/slack-mission.notifier';
import { eraseTools } from '../shared/agent-runtime';
import { buildWebSearchTools } from './web-search-wiring';

const POLL_MS = 2000;
const TICK_MS = 5000;

function buildExecutor(researchAgent: ReturnType<typeof makeResearchAgent>) {
  const slack = new WebClient(process.env.SLACK_BOT_TOKEN ?? '');
  return new MissionExecutor({
    queue: new DrizzleMissionQueue(),
    control: new DrizzleMissionControl(),
    runner: new AgentMissionRunner({ runner: new MastraRunner(), agent: researchAgent }),
    notifier: new SlackMissionNotifier({
      postMessage: (message) => slack.chat.postMessage(message),
    }),
    now: () => new Date(),
    timeoutMs: MISSION_TIMEOUT_MS,
    pollMs: POLL_MS,
    maxConcurrent: MISSION_MAX_CONCURRENT,
    tickMs: TICK_MS,
  });
}

export function buildAssistantAgents() {
  const { searchWeb } = buildWebSearchTools();
  const researchAgent = makeResearchAgent({ searchWeb });
  const executor = buildExecutor(researchAgent);
  const store = new DrizzleMissionStore();
  const { startMission, missionStatus, cancelMission } = eraseTools({
    startMission: makeStartMission({
      store,
      queue: new DrizzleMissionQueue(),
      wake: () => void executor.tick().catch(() => undefined),
    }),
    missionStatus: makeMissionStatus(store),
    cancelMission: makeCancelMission({ store, control: new DrizzleMissionControl() }),
  });
  const missionAgent = makeMissionAgent({ startMission, missionStatus, cancelMission });
  if (missionsEnabled()) {
    executor.start();
  }
  return { researchAgent, missionAgent };
}
