CREATE TABLE IF NOT EXISTS interview_offer (
  id text PRIMARY KEY NOT NULL,
  requester_user_id text NOT NULL,
  position text,
  location text,
  created_at integer NOT NULL,
  expires_at integer NOT NULL
);
CREATE TABLE IF NOT EXISTS interview_slot (
  id text PRIMARY KEY NOT NULL,
  offer_id text NOT NULL,
  starts_at integer NOT NULL,
  status text NOT NULL,
  booked_at integer
);
CREATE INDEX IF NOT EXISTS interview_slot_offer_idx ON interview_slot (offer_id);
CREATE TABLE IF NOT EXISTS interview_offer_token (
  token_hash text PRIMARY KEY NOT NULL,
  offer_id text NOT NULL,
  used_at integer
);
CREATE INDEX IF NOT EXISTS interview_offer_token_offer_idx ON interview_offer_token (offer_id);
