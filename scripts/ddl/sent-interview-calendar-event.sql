-- ============================================================================
-- sent_interview.calendar_event_id — identifiant de l'événement Google Agenda
-- ============================================================================
--
-- Sert à supprimer l'événement quand l'entretien est annulé et à le déplacer
-- quand il est reporté. Nullable : les entretiens sans événement (agenda non
-- configuré, ou envoyés avant cette colonne) n'en ont pas.
-- Pas de forme IF NOT EXISTS en SQLite : « duplicate column name » = déjà fait.
-- À appliquer AVANT le déploiement : une fois la colonne déclarée dans
-- schema-recruitment.ts, Drizzle la nomme dans chaque INSERT.

ALTER TABLE sent_interview ADD COLUMN calendar_event_id TEXT;
