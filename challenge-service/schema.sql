CREATE TABLE IF NOT EXISTS participants (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  first_name text NOT NULL,
  answers jsonb NOT NULL,
  timezone text NOT NULL DEFAULT 'America/Chicago',
  ref_code text NOT NULL UNIQUE,
  referred_by bigint REFERENCES participants(id),
  marketing_opt_in boolean NOT NULL DEFAULT false,
  marketing_opt_in_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS participants_referred_by ON participants(referred_by);
CREATE TABLE IF NOT EXISTS email_links (
  token_hash text PRIMARY KEY,
  participant_id bigint NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS email_links_participant ON email_links(participant_id, created_at);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  participant_id bigint NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS checkins (
  participant_id bigint NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  day int NOT NULL CHECK (day BETWEEN 1 AND 10),
  local_date date NOT NULL,
  feeling int CHECK (feeling BETWEEN 1 AND 5),
  note text,
  at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (participant_id, day),
  UNIQUE (participant_id, local_date)
);
CREATE TABLE IF NOT EXISTS credits (
  participant_id bigint PRIMARY KEY REFERENCES participants(id),
  amount_usd int NOT NULL DEFAULT 50,
  status text NOT NULL DEFAULT 'pending',
  earned_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip_hash text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attempts_ip ON attempts(ip_hash, at);
