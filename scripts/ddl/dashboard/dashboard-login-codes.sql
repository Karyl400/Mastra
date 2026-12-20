CREATE TABLE IF NOT EXISTS dashboard_login_codes (
  email text PRIMARY KEY NOT NULL,
  code_hash text NOT NULL,
  expires_at integer NOT NULL,
  attempts integer NOT NULL DEFAULT 0
);
