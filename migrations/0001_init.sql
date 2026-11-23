-- One row per player per daily challenge.
-- `rounds` is a JSON array with one outcome per round:
-- the try the cell was found on (1-3), or 0 when it was not found.
CREATE TABLE results (
  day TEXT NOT NULL,
  player_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  rounds TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (day, player_id)
);

-- Running totals, so reading stats touches a few rows, not every result.
CREATE TABLE score_counts (
  day TEXT NOT NULL,
  score INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (day, score)
);

CREATE TABLE round_counts (
  day TEXT NOT NULL,
  round INTEGER NOT NULL,
  outcome INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (day, round, outcome)
);

-- Keep the totals in step with `results` in the same transaction.
CREATE TRIGGER results_count AFTER INSERT ON results
BEGIN
  INSERT INTO score_counts (day, score, count)
  VALUES (NEW.day, NEW.score, 1)
  ON CONFLICT (day, score) DO UPDATE SET count = count + 1;

  INSERT INTO round_counts (day, round, outcome, count)
  SELECT NEW.day, key, value, 1 FROM json_each(NEW.rounds) WHERE true
  ON CONFLICT (day, round, outcome) DO UPDATE SET count = count + 1;
END;
