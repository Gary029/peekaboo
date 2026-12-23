-- Coaches' own words only. GRID match data must never be stored here.
CREATE TABLE plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edit_key_hash bytea NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  opponent text NOT NULL DEFAULT '' CHECK (char_length(opponent) <= 80),
  map text NOT NULL DEFAULT '' CHECK (char_length(map) <= 40),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 4000),
  cards jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(cards) = 'array' AND jsonb_array_length(cards) <= 3),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
