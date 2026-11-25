-- Caps how many results one network can send per day (see worker/index.ts).
-- `ip_hash` is an HMAC of the day and the client's IP (IPv6 by /64) with a
-- secret key, so it cannot be linked across days or reversed without the key.
-- NULL for rows written before this migration and for seeded rows.
ALTER TABLE results ADD COLUMN ip_hash TEXT;

CREATE INDEX results_day_ip ON results (day, ip_hash);
