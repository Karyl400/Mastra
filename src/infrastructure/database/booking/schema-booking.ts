import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';

export const interviewOffer = sqliteTable('interview_offer', {
  id: text('id').primaryKey(),
  requesterUserId: text('requester_user_id').notNull(),
  position: text('position'),
  location: text('location'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
});

export const interviewSlot = sqliteTable(
  'interview_slot',
  {
    id: text('id').primaryKey(),
    offerId: text('offer_id').notNull(),
    startsAt: integer('starts_at', { mode: 'timestamp_ms' }).notNull(),
    status: text('status').notNull(),
    bookedAt: integer('booked_at', { mode: 'timestamp_ms' }),
  },
  (table) => [index('interview_slot_offer_idx').on(table.offerId)],
);

export const interviewOfferToken = sqliteTable(
  'interview_offer_token',
  {
    tokenHash: text('token_hash').primaryKey(),
    offerId: text('offer_id').notNull(),
    usedAt: integer('used_at', { mode: 'timestamp_ms' }),
  },
  (table) => [index('interview_offer_token_offer_idx').on(table.offerId)],
);
