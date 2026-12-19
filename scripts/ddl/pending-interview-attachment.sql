-- pending_interview_email.attachment_file_id / attachment_name — le fichier Slack à joindre à l'invitation.
-- NULL (lignes existantes) = pas de pièce jointe choisie par le demandeur. `ALTER TABLE … ADD COLUMN`
-- n'a pas de `IF NOT EXISTS` en SQLite : rejouer ce fichier échoue avec `duplicate column name`, erreur bénigne.
ALTER TABLE pending_interview_email ADD COLUMN attachment_file_id TEXT;
ALTER TABLE pending_interview_email ADD COLUMN attachment_name TEXT;
