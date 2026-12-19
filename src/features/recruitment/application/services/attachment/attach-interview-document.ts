import { logger } from '../../../../../shared/logger';
import type { InterviewAttachment } from './interview-attachment';

export type AttachmentLoader = () => Promise<InterviewAttachment | null>;

const ATTACHMENT_FAILED_REPLY =
  'Je n’arrive pas à joindre le document d’accueil — rien n’est parti. Préviens la personne qui le tient à jour, puis redis-moi « oui ».';

export async function attachInterviewDocument(
  load: AttachmentLoader | undefined,
): Promise<{ ok: true; files: InterviewAttachment[] | undefined } | { ok: false; reply: string }> {
  if (!load) {
    return { ok: true, files: undefined };
  }
  try {
    const file = await load();
    return { ok: true, files: file ? [file] : undefined };
  } catch (error) {
    logger.error('Document joint illisible — envoi suspendu', { error: String(error) });
    return { ok: false, reply: ATTACHMENT_FAILED_REPLY };
  }
}
