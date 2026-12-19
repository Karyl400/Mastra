import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core';

export const pendingInterviewEmail = sqliteTable('pending_interview_email', {
  conversationId: text('conversation_id').primaryKey(),
  requesterUserId: text('requester_user_id').notNull(),
  to: text('to_email').notNull(),
  candidateName: text('candidate_name'),
  startsAt: text('starts_at').notNull(),
  position: text('position'),
  location: text('location'),
  replyTo: text('reply_to'),
  kind: text('kind'),
  reminder: integer('reminder', { mode: 'boolean' }),
  attachmentFileId: text('attachment_file_id'),
  attachmentName: text('attachment_name'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
});

export type PendingInterviewEmailRow = typeof pendingInterviewEmail.$inferSelect;

export const sentInterview = sqliteTable(
  'sent_interview',
  {
    toEmail: text('to_email').notNull(),
    startsAt: integer('starts_at', { mode: 'timestamp_ms' }).notNull(),
    candidateName: text('candidate_name'),
    position: text('position'),
    location: text('location'),
    sentAt: integer('sent_at', { mode: 'timestamp_ms' }).notNull(),
    requesterUserId: text('requester_user_id'),
    reminderWanted: integer('reminder_wanted', { mode: 'boolean' }),
    remindedAt: integer('reminded_at', { mode: 'timestamp_ms' }),
    calendarEventId: text('calendar_event_id'),
  },
  (table) => [primaryKey({ columns: [table.toEmail, table.startsAt] })],
);

export type SentInterviewRow = typeof sentInterview.$inferSelect;

export const interviewFeedback = sqliteTable('interview_feedback', {
  id: text('id').primaryKey(),
  requesterUserId: text('requester_user_id').notNull(),
  candidateName: text('candidate_name'),
  position: text('position'),
  startsAt: integer('starts_at', { mode: 'timestamp_ms' }).notNull(),
  askedAt: integer('asked_at', { mode: 'timestamp_ms' }).notNull(),
  status: text('status').notNull(),
  opinion: text('opinion'),
  answeredAt: integer('answered_at', { mode: 'timestamp_ms' }),
});

export type InterviewFeedbackRow = typeof interviewFeedback.$inferSelect;
