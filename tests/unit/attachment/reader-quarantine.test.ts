import { describe, it, expect } from 'vitest';

import { makeDocumentReaderAgent } from '../../../src/features/attachment/application/agents/document-reader-agent';
import {
  findForbiddenReaderTools,
  READER_ALLOWED_TOOLS,
} from '../../../src/features/attachment/domain/services/reader-tool-quarantine';

const ONLY_READER = { readAttachment: { id: 'readAttachment' } } as never;

describe('documentReaderAgent — quarantaine par liste d’autorisés', () => {
  it('se construit avec readAttachment seul', () => {
    expect(makeDocumentReaderAgent(ONLY_READER).id).toBe('documentReaderAgent');
  });

  it.each([
    'sendNotification',
    'generateDocument',
    'getChannelHistory',
    'getUserConversations',
    'searchKnowledge',
    'scheduleReminder',
    'inviteToChannel',
    'scheduleCandidateInterview',
    'getEmployeeProfile',
    'unknownFutureTool',
  ])('REFUSE DE SE CONSTRUIRE avec %s', (name) => {
    expect(() =>
      makeDocumentReaderAgent({ ...(ONLY_READER as object), [name]: {} } as never),
    ).toThrow(new RegExp(name));
  });

  it("nomme la règle dans l'erreur", () => {
    expect(() =>
      makeDocumentReaderAgent({ readAttachment: {}, sendNotification: {} } as never),
    ).toThrow(/non fiable/);
  });

  it('la liste autorisée ne contient que readAttachment', () => {
    expect(READER_ALLOWED_TOOLS).toEqual(['readAttachment']);
    expect(findForbiddenReaderTools(['readAttachment'])).toEqual([]);
  });
});
