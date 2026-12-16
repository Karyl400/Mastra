import { Agent } from '@mastra/core/agent';
import { describe, expect, it } from 'vitest';
import type { AgentSpec } from '../../../src/shared/agent-runtime';
import {
  MastraRunner,
  type MastraGenerator,
} from '../../../src/infrastructure/agent-runtimes/mastra/mastra-runner';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';
import type { Scenario } from '../../../src/infrastructure/agent-runtimes/fake/scenario';
import { agentRunnerContract } from '../agent-runtime/agent-runner-contract';
import { scriptedModel } from './scripted-model';

function realAgent(scenario: Scenario) {
  return (spec: AgentSpec): MastraGenerator => {
    if (scenario.unreadableTrace) {
      return { generate: async () => ({ text: '' }) };
    }
    const tools = Object.fromEntries(spec.tools.map((tool) => [tool.id, toMastraTool(tool)]));
    return new Agent({
      id: spec.id,
      name: spec.id,
      instructions: spec.instructions,
      model: scriptedModel(scenario),
      tools,
    }) as unknown as MastraGenerator;
  };
}

agentRunnerContract(
  'MastraRunner',
  (scenario) => new MastraRunner({ buildAgent: realAgent(scenario) }),
);

describe('MastraRunner', () => {
  it('ne sait pas reprendre un run', async () => {
    expect(new MastraRunner().capabilities).toEqual({ resume: false, classify: false });
    await expect(new MastraRunner().resume()).rejects.toThrow('resume');
  });
});
