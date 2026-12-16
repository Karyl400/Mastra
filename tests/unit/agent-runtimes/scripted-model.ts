import type { Scenario } from '../../../src/infrastructure/agent-runtimes/fake/scenario';

export function scriptedModel(scenario: Scenario) {
  let index = 0;
  return {
    specificationVersion: 'v4' as const,
    provider: 'scripted',
    modelId: 'scripted-1',
    supportedUrls: {},
    async doGenerate() {
      const step = scenario.steps[index++];
      const usage = { inputTokens: 3, outputTokens: 2, totalTokens: 5 };
      if (step && 'call' in step) {
        return {
          content: [
            {
              type: 'tool-call' as const,
              toolCallId: `c${index}`,
              toolName: step.call.name,
              input: JSON.stringify(step.call.input),
            },
          ],
          finishReason: 'tool-calls' as const,
          usage,
          warnings: [],
        };
      }
      const text = step && 'text' in step ? step.text : '';
      return {
        content: [{ type: 'text' as const, text }],
        finishReason: 'stop' as const,
        usage,
        warnings: [],
      };
    },
    async doStream() {
      throw new Error('doStream non utilisé par generate()');
    },
  } as never;
}
