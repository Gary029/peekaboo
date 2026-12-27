-- Does the plans table refuse wrong data? Open in DataGrip on the local `peekaboo` database and run it all.
-- Every plan here is made up, and ROLLBACK at the end removes them. An error means a rule is missing.
BEGIN;

DO $$
DECLARE
  bad text;
  saved plans;
BEGIN
  INSERT INTO plans (edit_key_hash, title, cards) VALUES ('\x00', 'Made-up plan', '[{}, {}, {}]') RETURNING * INTO saved;
  ASSERT saved.version = 1 AND saved.notes = '' AND saved.created_at IS NOT NULL, 'defaults are wrong';
  INSERT INTO plans (edit_key_hash, title, cards) SELECT '\x00', repeat('a', 120), jsonb_agg(n) FROM generate_series(1, 25) n;

  FOREACH bad IN ARRAY ARRAY[
    $q$('\x00', '', '', '', '', '[]')$q$,                      -- no title
    $q$('\x00', repeat('a', 121), '', '', '', '[]')$q$,        -- title too long
    $q$(NULL, 'x', '', '', '', '[]')$q$,                       -- no edit key
    $q$('\x00', 'x', repeat('a', 81), '', '', '[]')$q$,        -- opponent too long
    $q$('\x00', 'x', '', repeat('a', 41), '', '[]')$q$,        -- map too long
    $q$('\x00', 'x', '', '', repeat('a', 4001), '[]')$q$,      -- notes too long
    $q$('\x00', 'x', '', '', '', '{}')$q$,                     -- cards not a list
    $q$('\x00', 'x', '', '', '', '[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26]')$q$ -- 26 cards
  ] LOOP
    BEGIN
      EXECUTE 'INSERT INTO plans (edit_key_hash, title, opponent, map, notes, cards) VALUES ' || bad;
    EXCEPTION WHEN check_violation OR not_null_violation THEN CONTINUE;
    END;
    RAISE EXCEPTION 'The table accepted wrong data: %', left(bad, 60);
  END LOOP;
  RAISE NOTICE 'OK: 2 good plans saved, 8 wrong ones refused.';
END $$;

-- What is stored, by size. The words of a plan are not shown.
SELECT count(*) AS plans, max(jsonb_array_length(cards)) AS most_cards, max(char_length(notes)) AS longest_notes, pg_size_pretty(pg_total_relation_size('plans')) AS size FROM plans;

ROLLBACK;
