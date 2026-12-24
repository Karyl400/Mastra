-- Passages indexés des documents déposés dans Slack (recherche hybride, embedding local 384 dimensions).
-- Rejouable : IF NOT EXISTS partout. À APPLIQUER EN PRODUCTION AVANT LE DÉPLOIEMENT, et seulement après
-- l'accord explicite du propriétaire. Sans la table, l'indexation échoue en `no such table`.
CREATE TABLE IF NOT EXISTS attachment_chunks (
  id TEXT PRIMARY KEY NOT NULL,
  document_id TEXT NOT NULL,
  owner_slack_user_id TEXT NOT NULL,
  conversation_key TEXT NOT NULL,
  document_title TEXT NOT NULL,
  section TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  text TEXT NOT NULL,
  indexed TEXT NOT NULL,
  embedding BLOB NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attachment_chunks_conversation ON attachment_chunks (conversation_key);
CREATE INDEX IF NOT EXISTS idx_attachment_chunks_owner ON attachment_chunks (owner_slack_user_id);
CREATE INDEX IF NOT EXISTS idx_attachment_chunks_expires_at ON attachment_chunks (expires_at);
