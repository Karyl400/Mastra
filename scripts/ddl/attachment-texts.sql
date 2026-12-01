-- Texte des documents déposés dans Slack (lecture par documentReaderAgent).
-- Rejouable : IF NOT EXISTS partout. À APPLIQUER EN PRODUCTION AVANT LE DÉPLOIEMENT : une fois la
-- table déclarée dans schema.ts, readAttachment échoue en `no such table` tant qu'elle manque.
CREATE TABLE IF NOT EXISTS attachment_texts (
  id TEXT PRIMARY KEY NOT NULL,
  owner_slack_user_id TEXT NOT NULL,
  conversation_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  kind TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  text TEXT NOT NULL,
  truncated INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attachment_texts_conversation ON attachment_texts (conversation_key, created_at);
CREATE INDEX IF NOT EXISTS idx_attachment_texts_owner ON attachment_texts (owner_slack_user_id);
CREATE INDEX IF NOT EXISTS idx_attachment_texts_expires_at ON attachment_texts (expires_at);
