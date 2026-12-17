# Crypt Brawl — Match Log and Replays

Every match is recorded as an **event log**: the setup (players, heroes and the secret
random seed), then every action in order, each with the events it produced. Storing
what happened, in order, rather than only the final result, is called **event sourcing**.
Replaying the log from the start rebuilds the match exactly, because the rules engine is
deterministic: the same seed and the same actions always give the same shuffles, random
discards and results.

The log is used for three things:

1. **Crash recovery**: matches in progress are rebuilt when the server restarts.
2. **Analysis**: any match can be replayed turn by turn or exported to a file.
3. **Testing**: recorded matches are replayed against the current rules on every test run.

## Where it is stored

PostgreSQL, enabled by `DATABASE_URL` (see `apps/server/src/db/migrations.ts`).

| Table            | One row per            | Notes                                                                   |
| ---------------- | ---------------------- | ----------------------------------------------------------------------- |
| `matches`        | match                  | `status`: `playing`, `finished` or `abandoned`; `seed`; `rules_version` |
| `match_players`  | player in a match      | seat, name, hero; `result` once the match ends                          |
| `match_actions`  | action (seq 0 = setup) | `action` and `events` as JSON; key `(match_id, seq)`                    |
| `guest_sessions` | guest player           | **hash** of the reconnect token, name, last seen                        |

The seed is secret while a match is live (it would reveal every shuffle) and never leaves
the server; after the match it is just part of the record.

## How writes work

Players never wait for the database. Each match has its own in-memory write queue
(`BackgroundWriter`):

- Only one write per match is in flight. A new action is written immediately if nothing is
  in flight; anything that arrives meanwhile goes out together in the next write, in one
  transaction. Normally that is one action per write (writes take milliseconds, plays are
  seconds apart); if the database is slow, writes simply get bigger.
- A failed write is retried after 1 s, 2 s, 4 s … up to 30 s, keeping the order.
- Every write is idempotent (`ON CONFLICT DO NOTHING` on `(match_id, seq)`), so a retry can
  never duplicate or reorder anything.

| What happens                                     | What is lost                                                 |
| ------------------------------------------------ | ------------------------------------------------------------ |
| Normal shutdown (deploy, restart, host sleeping) | Nothing: queued writes finish first (up to 10 s)             |
| Crash (out of memory, killed)                    | Only actions not yet written: normally 0–1                   |
| Database down for a while                        | Nothing, unless the server also stops; writes wait and retry |

## Recovery after a restart

At startup the server loads recent guest sessions and every match still marked `playing`,
replays each one, and recreates its room with all players shown as reconnecting. The
60-second forfeit clocks only start once the first player comes back, so a restart
doesn't knock everyone out. A match nobody returns to is marked `abandoned` when its room
is cleaned up (10 minutes). If the last few actions were lost in a crash, players continue
from the last saved action.

## Rules versions

Each match stores the rules it was played under (`RULES_VERSION` in `game-data`, e.g.
`engine-1+cards-v2`). A match only replays exactly under the same rules. Bump
`CARD_SET_VERSION` when cards change and `ENGINE_VERSION` when the engine's behaviour
changes. Matches in progress under older rules are not restored after an upgrade.

## Replaying a match

```bash
pnpm --filter @crypt-brawl/server replay --latest                          # needs DATABASE_URL
pnpm --filter @crypt-brawl/server replay <match id> --export match.json    # save to a file
pnpm --filter @crypt-brawl/server replay --file match.json                 # no database needed
```

It prints the match turn by turn, checks every replayed event against the recording, and
exits with code 1 if they differ. Add `--quiet` for just the summary.

## Recorded matches as tests

`packages/simulator/fixtures/matches/*.json` are replayed on every test run and must
reproduce every recorded event, so any engine change that alters how a game plays out is
caught. Export real matches with `--export` and drop them in the folder to add them.

After a deliberate rules change, files from older rules versions are skipped; re-record the
generated ones with:

```bash
pnpm --filter @crypt-brawl/simulator fixtures
```

## Why not Kafka?

Kafka is also a log, built for very high volumes and many services reading the same
stream. A match writes a few small rows per minute; PostgreSQL handles this easily and also
answers queries. Moving the events to Kafka later would be straightforward if the game ever
runs on several servers with live analytics.
