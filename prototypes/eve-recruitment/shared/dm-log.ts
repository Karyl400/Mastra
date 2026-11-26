import type { ConversationExcerpt } from '../vendor/src/features/knowledge/domain/entities/conversation-excerpt';

export const DM_LOG: Readonly<Record<string, readonly ConversationExcerpt[]>> = {
  'emp-bola': [
    {
      source: 'bot_memory',
      speaker: 'Bola Eze',
      text: 'Peux-tu me rappeler la procédure de congés ?',
      at: new Date('2026-11-06T09:00:00Z'),
    },
  ],
  'emp-chidi': [
    {
      source: 'bot_memory',
      speaker: 'Chidi Okafor',
      text: 'Je veux changer de poste, comment faire ?',
      at: new Date('2026-11-06T10:00:00Z'),
    },
  ],
};
