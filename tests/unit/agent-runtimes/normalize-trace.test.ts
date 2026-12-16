import { describe, expect, it } from 'vitest';
import { normalizeRun } from '../../../src/infrastructure/agent-runtimes/mastra/normalize-trace';

describe('normalizeRun — forme réelle des toolCalls de Mastra 1.57', () => {
  it('lit chunk.payload.toolName et chunk.payload.args', () => {
    const response = {
      text: 'ok',
      finishReason: 'stop',
      toolCalls: [
        { type: 'tool-call', payload: { toolCallId: '1', toolName: 'lookup', args: { q: 1 } } },
      ],
      usage: { inputTokens: 10, outputTokens: 4, inputTokenDetails: { cacheReadTokens: 6 } },
      steps: [{ response: { modelId: ' gpt-oss ' }, toolResults: [{ a: 1 }] }],
    };
    const run = normalizeRun(response, 'r1', 8);
    expect(run.toolCalls).toEqual([{ name: 'lookup', input: { q: 1 } }]);
    expect(run.usage).toEqual({ inputTokens: 10, outputTokens: 4, cachedInputTokens: 6 });
    expect(run.servedBy).toBe('gpt-oss');
    expect(run.steps).toBe(1);
    expect(run.toolResultsText).toBe('[[{"a":1}]]');
  });

  it('rend null, jamais [], quand la trace est illisible', () => {
    const run = normalizeRun({ text: 'x' }, 'r', 8);
    expect(run.toolCalls).toBeNull();
    expect(run.usage).toBeNull();
    expect(run.steps).toBeNull();
  });

  it('rend [] seulement pour une liste vide lisible', () => {
    expect(normalizeRun({ text: 'x', toolCalls: [] }, 'r', 8).toolCalls).toEqual([]);
  });

  it('requalifie en cut quand le plafond de pas est atteint en plein appel', () => {
    const run = normalizeRun({ finishReason: 'tool-calls', steps: [{}, {}] }, 'r', 2);
    expect(run.status).toBe('cut');
  });
});
