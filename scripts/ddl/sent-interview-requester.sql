-- ============================================================================
-- sent_interview.requester_user_id — qui a demandé l'entretien
-- ============================================================================
--
-- Sert à relancer le demandeur le lendemain (avis). Nullable : les entretiens
-- envoyés avant cette colonne n'ont pas de demandeur et ne sont pas relancés.
-- Pas de forme IF NOT EXISTS en SQLite : « duplicate column name » = déjà fait.

ALTER TABLE sent_interview ADD COLUMN requester_user_id TEXT;
