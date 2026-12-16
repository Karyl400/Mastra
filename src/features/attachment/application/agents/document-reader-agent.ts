import { DOCUMENT_READER_AGENT_ID } from '../../domain/services/attachment-policy';
import { defineAgent, type AgentSpec, type ToolSpec } from '../../../../shared/agent-runtime';

import { buildAgentInstructions } from '../../../../shared/security/llm-guardrail';
import {
  AGENT_STYLE_BLOCK,
  AGENT_ANTI_INVENTION_BLOCK,
  agentToolBoundary,
} from '../../../../shared/agent-style';
import { assertOnlyReaderTools } from '../../domain/services/reader-tool-quarantine';
import { DOCUMENT_READER_PROMPT } from '../services/document-reader-prompt';

export function makeDocumentReaderAgent(tools: Readonly<Record<string, ToolSpec>>): AgentSpec {
  assertOnlyReaderTools(Object.keys(tools));

  return defineAgent({
    id: DOCUMENT_READER_AGENT_ID,
    instructions: buildAgentInstructions(
      `${DOCUMENT_READER_PROMPT}\n\n${agentToolBoundary(tools)}\n\n${AGENT_STYLE_BLOCK}\n\n${AGENT_ANTI_INVENTION_BLOCK}`,
    ),
    tools: Object.values(tools),
  });
}
