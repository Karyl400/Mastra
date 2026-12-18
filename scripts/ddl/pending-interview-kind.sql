-- pending_interview_email.kind — distingue une invitation d'une annulation en attente de « oui ».
-- NULL (lignes existantes) = invitation. `ALTER TABLE … ADD COLUMN` n'a pas de `IF NOT EXISTS` en
-- SQLite : rejouer ce fichier échoue avec `duplicate column name: kind`, erreur bénigne.
ALTER TABLE pending_interview_email ADD COLUMN kind TEXT;
