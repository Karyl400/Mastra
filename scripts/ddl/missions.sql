-- Missions en arrière-plan (feature `mission`).
-- Rejouable : IF NOT EXISTS partout. À APPLIQUER EN PRODUCTION AVANT LE DÉPLOIEMENT, et seulement après
-- l'accord explicite du propriétaire.
CREATE TABLE IF NOT EXISTS missions (
  id TEXT PRIMARY KEY NOT NULL,
  requester_user_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  thread_ts TEXT,
  goal TEXT NOT NULL,
  access_level TEXT NOT NULL,
  status TEXT NOT NULL,
  result TEXT,
  error TEXT,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  started_at INTEGER,
  finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_missions_requester ON missions (requester_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_missions_status ON missions (status, created_at);
