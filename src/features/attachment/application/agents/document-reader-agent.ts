import { DOCUMENT_READER_AGENT_ID } from '../../domain/services/attachment-policy';
import { Agent } from '@mastra/core/agent';
import type { ToolsInput } from '@mastra/core/agent';

import { buildAgentInstructions } from '../../../../shared/security/llm-guardrail';
import { makeModelChain } from '../../../../shared/llm/model-fallback';
import {
  AGENT_STYLE_BLOCK,
  AGENT_ANTI_INVENTION_BLOCK,
  agentToolBoundary,
} from '../../../../shared/agent-style';
import { assertOnlyReaderTools } from '../../domain/services/reader-tool-quarantine';
import { markStepOutcomes } from '../../../../shared/tool-step-outcome';
import { DOCUMENT_READER_PROMPT } from '../services/document-reader-prompt';

export function makeDocumentReaderAgent(tools: ToolsInput) {
  assertOnlyReaderTools(Object.keys(tools));

  return new Agent({
    id: DOCUMENT_READER_AGENT_ID,
    name: 'Document Reader Agent',
    instructions: buildAgentInstructions(
      `${DOCUMENT_READER_PROMPT}\n\n${agentToolBoundary(tools)}\n\n${AGENT_STYLE_BLOCK}\n\n${AGENT_ANTI_INVENTION_BLOCK}`,
    ),
    model: makeModelChain(),
    tools: markStepOutcomes(tools),
  });
}
