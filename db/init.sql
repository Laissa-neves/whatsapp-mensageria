CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS campaigns (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS contacts (
  wa_id text PRIMARY KEY,
  name  text NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wa_id         text NOT NULL,
  direction     text NOT NULL CHECK (direction IN ('in', 'out')),
  body          text NOT NULL,
  status        text NOT NULL CHECK (status IN ('queued', 'sent', 'failed', 'received')),
  campaign_id   uuid REFERENCES campaigns (id),
  wa_message_id text UNIQUE,
  error         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  sent_at       timestamptz
);

CREATE INDEX IF NOT EXISTS messages_queue_idx ON messages (created_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS messages_contact_idx ON messages (wa_id, created_at);
