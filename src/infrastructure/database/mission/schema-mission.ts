import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';

export const missions = sqliteTable(
  'missions',
  {
    id: text('id').primaryKey(),
    requesterUserId: text('requester_user_id').notNull(),
    channel: text('channel').notNull(),
    threadTs: text('thread_ts'),
    goal: text('goal').notNull(),
    accessLevel: text('access_level').notNull(),
    status: text('status').notNull(),
    result: text('result'),
    error: text('error'),
    cancelRequested: integer('cancel_requested', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }),
    finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('idx_missions_requester').on(table.requesterUserId, table.createdAt),
    index('idx_missions_status').on(table.status, table.createdAt),
  ],
);

export type MissionRow = typeof missions.$inferSelect;
