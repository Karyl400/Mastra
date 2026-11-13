-- Registre des exécutions d'outils agissants (anti-doublon partagé entre instances).
-- Rejouable : IF NOT EXISTS partout. Sans cette table, la garde retombe sur la mémoire de
-- l'instance, avec un avertissement dans les journaux.
CREATE TABLE IF NOT EXISTS tool_run_keys (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tool_run_keys_expires_at ON tool_run_keys (expires_at);
