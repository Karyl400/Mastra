import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const dashboardLoginCodes = sqliteTable('dashboard_login_codes', {
  email: text('email').primaryKey(),
  codeHash: text('code_hash').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  attempts: integer('attempts').notNull().default(0),
});
