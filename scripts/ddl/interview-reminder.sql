-- ============================================================================
-- Rappel au candidat — trois colonnes
-- ============================================================================
--
-- pending_interview_email.reminder : le demandeur a-t-il laissé le rappel actif ?
-- sent_interview.reminder_wanted   : recopié au « oui », lu par le cron du matin.
-- sent_interview.reminded_at       : la PRISE du rappel (UPDATE … WHERE NULL, un compte).
--
-- Pas de forme IF NOT EXISTS en SQLite : « duplicate column name » = déjà fait.
-- À appliquer AVANT tout déploiement qui lit ces colonnes.

ALTER TABLE pending_interview_email ADD COLUMN reminder INTEGER;
ALTER TABLE sent_interview ADD COLUMN reminder_wanted INTEGER;
ALTER TABLE sent_interview ADD COLUMN reminded_at INTEGER;
