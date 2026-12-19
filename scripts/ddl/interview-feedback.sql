-- ============================================================================
-- interview_feedback — l'avis du demandeur sur un entretien passé
-- ============================================================================
--
-- Appliqué à la main, comme toutes les tables de ce dépôt (voir `CLAUDE.md`).
-- Rejouable : `IF NOT EXISTS`. Le fichier `sent-interview-requester.sql` va avec.
--
-- Rétention : date de l'entretien + 183 jours, purgée par le cron quotidien.
-- AUCUNE adresse de candidat : nom et poste seulement. `id` est une empreinte.

CREATE TABLE IF NOT EXISTS interview_feedback (
  id                TEXT    PRIMARY KEY,
  requester_user_id TEXT    NOT NULL,
  candidate_name    TEXT,
  position          TEXT,
  starts_at         INTEGER NOT NULL,
  asked_at          INTEGER NOT NULL,
  status            TEXT    NOT NULL,
  opinion           TEXT,
  answered_at       INTEGER
);

CREATE INDEX IF NOT EXISTS interview_feedback_requester_idx
  ON interview_feedback (requester_user_id, status);
CREATE INDEX IF NOT EXISTS interview_feedback_starts_idx
  ON interview_feedback (starts_at);
