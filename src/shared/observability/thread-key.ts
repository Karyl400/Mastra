import { createHash } from 'node:crypto';

export function threadKey(conversationId: string): string {
  return createHash('sha256').update(conversationId).digest('hex').slice(0, 10);
}
