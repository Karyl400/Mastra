-- Réponses mises en cache par similarité (cache sémantique, éteint par défaut : SEMANTIC_CACHE).
-- Rejouable : IF NOT EXISTS partout. À APPLIQUER EN PRODUCTION AVANT LE DÉPLOIEMENT, et seulement après
-- l'accord explicite du propriétaire. Sans la table, la lecture et l'écriture du cache échouent en
-- `no such table` (le message de la personne n'est pas bloqué : le cache dégrade en silence).
CREATE TABLE IF NOT EXISTS semantic_cache (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL,
  question TEXT NOT NULL,
  embedding BLOB NOT NULL,
  answer TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_semantic_cache_scope ON semantic_cache (scope);
CREATE INDEX IF NOT EXISTS idx_semantic_cache_expires_at ON semantic_cache (expires_at);
