import { SessionManager, wrapExternalData } from '../../../../shared/security/llm-guardrail';

const documentSessionManager = new SessionManager();

const DOCUMENT_SESSION_ID = 'attachment-document-content';

export function wrapDocumentText(text: string, preface: string): string {
  return `${preface}\n${wrapExternalData(text, DOCUMENT_SESSION_ID, documentSessionManager)}`;
}
