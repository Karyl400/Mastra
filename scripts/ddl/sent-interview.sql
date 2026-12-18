-- ============================================================================
-- sent_interview — la trace d'un entretien ENVOYÉ, pour pouvoir l'annuler
-- ============================================================================
--
-- Appliqué à la main, comme toutes les tables de ce dépôt (voir `CLAUDE.md`).
-- Rejouable : `IF NOT EXISTS`.
--
-- Rétention : jusqu'à la date de l'entretien + 30 jours, purgée par le cron quotidien.
-- AUCUNE colonne pour le sujet ni le corps : l'email est re-rendu par un gabarit.

CREATE TABLE IF NOT EXISTS sent_interview (
  to_email       TEXT    NOT NULL,
  starts_at      INTEGER NOT NULL,
  candidate_name TEXT,
  position       TEXT,
  location       TEXT,
  sent_at        INTEGER NOT NULL,
  PRIMARY KEY (to_email, starts_at)
);
