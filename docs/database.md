# Database

Cloudflare D1 (SQLite), bound to the Worker as `DB`. Schema source of truth:
[`migrations/`](../migrations/).

```mermaid
erDiagram
    results {
        TEXT day PK "YYYY-MM-DD, the player's local date"
        TEXT player_id PK "anonymous UUID from the client"
        INTEGER score "0-15, computed by the Worker"
        TEXT rounds "JSON array, one outcome per round"
        INTEGER created_at "unix seconds, defaults to now"
    }
    score_counts {
        TEXT day PK
        INTEGER score PK "0-15"
        INTEGER count "players with this score"
    }
    round_counts {
        TEXT day PK
        INTEGER round PK "0-4, index into rounds"
        INTEGER outcome PK "try found on (1-3), 0 = missed"
        INTEGER count "players with this outcome"
    }

    results }|--|| score_counts : "(day, score) → (day, score)"
    results }|--|{ round_counts : "(day, rounds[i]) → (day, round = i, outcome)"
```

## Notes

- **No foreign keys.** `score_counts` and `round_counts` are running totals
  derived from `results`. The `results_count` trigger updates them in the same
  transaction as each insert, so stats reads touch a few rows instead of every
  result.
- **One result per player per day**, enforced by the `(day, player_id)`
  primary key. The Worker inserts with `ON CONFLICT DO NOTHING` and answers 409.
- **`rounds` format:** e.g. `[1, 2, 0, 3, 1]` means round 1 found on the first
  try, round 3 missed, and so on. The score is 3, 2 or 1 points per found
  round, so that example scores 9.
- The totals are not updated on delete or update. If rows in `results` are
  ever removed or changed, rebuild the totals from `results`.
