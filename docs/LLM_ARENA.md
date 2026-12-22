# LLM Arena: local models playing Crypt Brawl

`packages/llm-arena` plays two local [Ollama](https://ollama.com) models against each other
and records every match, so you can look for patterns and unfairness in the game.
It runs on your own machine and talks to Ollama on `http://localhost:11434`.
It uses the rules engine directly (no server, no browser), so a match is just a loop.

## Quick start

```bash
ollama pull llama3.2:3b          # about 2 GB; the default model for both seats
pnpm install
pnpm arena --matches 100 --out runs/night1
```

Stop it any time with Ctrl-C (it finishes the current match first; press again to quit now).
Run the **same command** again to carry on: matches already in `runs/night1/summary.jsonl`
are skipped. Look at the numbers whenever you like:

```bash
pnpm arena:report runs/night1
```

Try it without Ollama first, to check everything is wired up: `pnpm arena --a random --b random --matches 10 --out runs/try`.

## Options

| Option               | Default          | Meaning                                                             |
| -------------------- | ---------------- | ------------------------------------------------------------------- |
| `--a`, `--b`         | `llama3.2:3b`    | Model for player A and player B. `random` plays random legal moves. |
| `--matches`          | 20               | Total matches in the run (including ones already done).             |
| `--out`              | `runs/default`   | Folder for results.                                                 |
| `--heroes sella,ryn` | all pairs rotate | Always use these two heroes.                                        |
| `--host`             | localhost:11434  | Ollama address.                                                     |
| `--temperature`      | 0.6              | Higher is more varied, lower is steadier.                           |
| `--retries`          | 2                | Extra tries after an illegal answer.                                |
| `--timeout`          | 180              | Seconds to wait for one answer.                                     |
| `--max-actions`      | 400              | A match longer than this many plays is recorded as abandoned.       |
| `--verbose`          | off              | Print every move with the model's reason.                           |

Models that work well at small sizes (all fit on a laptop): `llama3.2:3b`, `qwen2.5:3b`,
`hermes3:3b`. Anything under about 1.5B parameters tends to make many illegal moves.

## What the models are told

- **System prompt** (same for both players, saved to `<out>/system-prompt.txt`): the full
  rules, all four heroes and every card of every deck. It is generated from the game data
  (`game-data`), so it cannot go out of date when a card changes. About 2,300 tokens.
- **Each turn**: the table (everyone's HP, guards and discard piles, hand sizes), what
  happened since their last turn, and their hand as a numbered list with what each card
  needs. Hidden information stays hidden: they never see an opponent's hand.
- **Answer format**: a JSON object (`reasoning`, `card`, `target`, plus `hit_targets`,
  `guard`, `discard`, `recover` only when a card in hand needs them). Ollama is given a JSON
  schema listing the legal values, so the model can only pick real hand numbers and living
  opponents.

Every answer is then checked by the real engine. If it is illegal, the model is told why
and tries again (up to `--retries`). If it still fails, a random legal move is played and
counted as a **fallback**. Fallback and retry rates are in the report: if they are high, the
model is too small and the match data says more about the model than about the game.

## Fairness of the setup

- Match _n_ always gets the same heroes, seats and shuffle seed, so runs are repeatable.
- Every 24 matches, each ordered hero pair is played with each model in each seat.
- Who goes first is random (decided by the match seed), so "went first" can be measured.
- With the same model in both seats, any lopsided win rate points at the game, not a
  smarter player. Use two different models when you want to compare the models.

## What is saved

```
runs/night1/
  system-prompt.txt   what the models were told
  config.json         options used
  summary.jsonl       one line per match: heroes, models, winner, turns, retries ...
  moves.jsonl         one line per play: card, reasoning, tries, fallback, HP of everyone
  matches/<id>.json   the whole match in the replay format (see MATCH_LOG.md)
```

The match files use the same format as the server's exported matches, so they replay
exactly under the rules version stored in the file.

## Limits

- Small models play poorly and some cards confuse them. That is part of the data (see the
  `reasoning` and `errors` fields), but the win rates are not what skilled players would see.
  For hero balance, `docs/BALANCE.md` and the heuristic bot are still the better source.
- Speed depends on your hardware. A 3B model on a CPU can take several seconds a play.
- Two players only (the matchup rotation and report are built for 2-player matches).
