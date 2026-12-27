-- A plan also holds the way into the site that the coach chose: one for each of three calls.
ALTER TABLE plans DROP CONSTRAINT plans_cards_check;
ALTER TABLE plans ADD CONSTRAINT plans_cards_check CHECK (jsonb_typeof(cards) = 'array' AND jsonb_array_length(cards) <= 25);
