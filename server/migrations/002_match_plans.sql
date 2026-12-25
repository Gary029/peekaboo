-- A match plan holds up to three calls, one habit of ours to change, one extra drill and a job for each player.
ALTER TABLE plans DROP CONSTRAINT plans_cards_check;
ALTER TABLE plans ADD CONSTRAINT plans_cards_check CHECK (jsonb_typeof(cards) = 'array' AND jsonb_array_length(cards) <= 10);
