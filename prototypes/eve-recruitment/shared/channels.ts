import type { ConversationExcerpt } from '../vendor/src/features/knowledge/domain/entities/conversation-excerpt';

export interface Channel {
  readonly id: string;
  readonly name: string;
  readonly members: readonly string[];
  readonly messages: readonly ConversationExcerpt[];
}

const at = (iso: string): Date => new Date(iso);

export const CHANNELS: readonly Channel[] = [
  {
    id: 'C_GENERAL',
    name: 'general',
    members: ['emp-ada', 'emp-bola', 'emp-chidi', 'emp-dayo-b', 'emp-dayo-a'],
    messages: [
      {
        source: 'channel',
        speaker: 'Ada Obi',
        text: 'Bienvenue à tous, la réunion du lundi est à 9h.',
        at: at('2026-11-02T08:00:00Z'),
      },
    ],
  },
  {
    id: 'C_ENG',
    name: 'engineering',
    members: ['emp-ada', 'emp-bola', 'emp-dayo-b'],
    messages: [
      {
        source: 'channel',
        speaker: 'Bola Eze',
        text: 'On a décidé de rester sur Postgres jusqu en mars.',
        at: at('2026-11-03T10:00:00Z'),
      },
      { source: 'channel', speaker: 'Dayo Bello', text: 'ok', at: at('2026-11-03T10:05:00Z') },
      {
        source: 'channel',
        speaker: 'Dayo Bello',
        text: 'Je suis bloqué sur la migration Kafka, il me faut un accès staging avant vendredi.',
        at: at('2026-11-04T09:00:00Z'),
      },
    ],
  },
  {
    id: 'C_MGMT',
    name: 'management',
    members: ['emp-ada'],
    messages: [
      {
        source: 'channel',
        speaker: 'Ada Obi',
        text: 'Budget recrutement validé pour le premier trimestre.',
        at: at('2026-11-05T12:00:00Z'),
      },
    ],
  },
];

export function channelsOf(personId: string): readonly Channel[] {
  return CHANNELS.filter((channel) => channel.members.includes(personId));
}

export function channelByName(raw: string): Channel | null {
  const wanted = raw.trim().replace(/^#/, '').toLowerCase();
  return CHANNELS.find((channel) => channel.name === wanted) ?? null;
}
