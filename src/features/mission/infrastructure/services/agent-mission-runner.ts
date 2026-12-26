import type { AgentRunner, AgentSpec } from '../../../../shared/agent-runtime';
import { sanitizeAgentOutput } from '../../../../shared/security/agent-output';
import { wrapAgentInput } from '../../../../shared/security/llm-guardrail';
import {
  buildSlackRequestContext,
  type SlackAccessLevel,
} from '../../../../shared/slack-request-context';
import type { Mission } from '../../domain/entities/mission';
import type { MissionRunner } from '../../domain/ports/mission-runner';

export interface AgentMissionRunnerDeps {
  readonly runner: AgentRunner;
  readonly agent: AgentSpec;
}

function brief(goal: string): string {
  return `Mission en arrière-plan. Objectif : ${goal}\nFais les recherches utiles et rends une synthèse structurée et courte.`;
}

function raceAbort<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('mission aborted'));
      return;
    }
    signal.addEventListener('abort', () => reject(new Error('mission aborted')), { once: true });
    work.then(resolve, reject);
  });
}

export class AgentMissionRunner implements MissionRunner {
  constructor(private readonly deps: AgentMissionRunnerDeps) {}

  async run(mission: Mission, signal: AbortSignal): Promise<string> {
    const request = buildSlackRequestContext({
      channel: mission.channel,
      threadTs: mission.threadTs ?? undefined,
      slackUserId: mission.requesterUserId,
      accessLevel: mission.accessLevel as SlackAccessLevel,
    });
    const run = await raceAbort(
      this.deps.runner.run(
        this.deps.agent,
        [{ role: 'user', content: wrapAgentInput(brief(mission.goal)) }],
        { request },
      ),
      signal,
    );
    if (!run.text.trim()) {
      throw new Error('empty mission result');
    }
    const text = sanitizeAgentOutput(run.text).text;
    return text;
  }
}
