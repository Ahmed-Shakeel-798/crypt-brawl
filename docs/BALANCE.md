# Balance Report

How balanced are the four heroes? Measured by simulating 60,000 matches (20,000 each with
2, 3 and 4 players) with two different bots, December 2026, card set `cards-v2`.

**Short version:** with players who play sensibly, the heroes are **not** balanced. Mortis
dominates 2-player games, Sella is strongest with 3–4 players, and Ryn is clearly the
weakest everywhere. The earlier random-bot numbers hid most of this.

## How it was measured

- **Random bot:** plays a random card with random choices. Fast, but plays badly.
- **Heuristic bot:** plans its turn and scores positions with a hand-written evaluation
  function (see [`HEURISTIC_BOT.md`](HEURISTIC_BOT.md)). Beats the random bot ~85% of the
  time.
- Every seat at a table is played by the same bot. Heroes are drawn at random for each
  match, and every match has a fixed seed, so the numbers can be reproduced exactly:

```bash
pnpm --filter @crypt-brawl/simulator report 20000                  # random bot
pnpm --filter @crypt-brawl/simulator report 20000 --bot heuristic  # heuristic bot (~20 min)
```

With 20,000 matches per table, a win rate is accurate to about ±1 percentage point.

## Results

Win rate per hero. A perfectly balanced hero wins 50% of 2-player games, 33.3% of
3-player games and 25% of 4-player games.

| Hero   | 2 players: random | 2 players: **heuristic** | 3 players: random | 3 players: **heuristic** | 4 players: random | 4 players: **heuristic** |
| ------ | ----------------- | ------------------------ | ----------------- | ------------------------ | ----------------- | ------------------------ |
| Brakka | 49.4%             | **38.2%**                | 35.3%             | **43.8%**                | 26.1%             | **32.0%**                |
| Sella  | 40.5%             | **60.6%**                | 30.6%             | **53.8%**                | 23.4%             | **44.9%**                |
| Mortis | 49.4%             | **83.5%**                | 30.7%             | **23.5%**                | 23.2%             | **14.2%**                |
| Ryn    | 60.7%             | **18.2%**                | 36.7%             | **12.3%**                | 27.4%             | **8.9%**                 |

The random bot made Ryn look like the strongest hero and Sella the weakest. With sensible
play it's the other way round, exactly the distortion expected: Ryn's simple cards work
fine when played at random, and Sella's cards need judgement.

### 2-player head to head (heuristic bot)

Each cell is the row hero's win rate against the column hero.

|        | Brakka | Sella | Mortis | Ryn   |
| ------ | ------ | ----- | ------ | ----- |
| Brakka | —      | 26.3% | 16.8%  | 70.9% |
| Sella  | 73.7%  | —     | 25.2%  | 81.9% |
| Mortis | 83.2%  | 74.8% | —      | 92.4% |
| Ryn    | 29.1%  | 18.1% | 7.6%   | —     |

There's a clear pecking order: Mortis > Sella > Brakka > Ryn. Mortis beats Ryn 92% of the
time.

### Who goes first

| Players | First player wins (random) | First player wins (heuristic) | Fair |
| ------- | -------------------------- | ----------------------------- | ---- |
| 2       | 56.1%                      | **59.7%**                     | 50%  |
| 3       | 34.5%                      | 33.9%                         | 33%  |
| 4       | 25.9%                      | 25.3%                         | 25%  |

Going first is a real advantage in 2-player games only.

## Is it the game, or the bot?

The bot's weights are judgement calls, so a result could come from the bot's style rather
than the cards. To check, 2- and 4-player games were rerun with four quite different play
styles (3,000 and 1,500 matches each):

| Style       | What changes                            | 2p: Brakka | Sella | Mortis | Ryn   | 4p: Brakka | Sella | Mortis | Ryn   |
| ----------- | --------------------------------------- | ---------- | ----- | ------ | ----- | ---------- | ----- | ------ | ----- |
| Balanced    | the default weights                     | 37.3%      | 59.9% | 84.5%  | 18.2% | 31.6%      | 44.5% | 15.5%  | 8.4%  |
| Aggressive  | values damage more, its own safety less | 40.8%      | 50.0% | 77.5%  | 31.5% | 38.6%      | 44.4% | 6.7%   | 10.3% |
| Defensive   | values HP and guards much more          | 38.5%      | 64.9% | 84.0%  | 12.6% | 37.2%      | 31.9% | 16.3%  | 14.5% |
| Card-hungry | values cards in hand much more          | 36.5%      | 60.6% | 80.0%  | 22.7% | 35.7%      | 42.7% | 10.3%  | 11.3% |

The ranking holds in every style: Mortis on top with 2 players and near the bottom with 4,
Ryn last or close to it everywhere. So these are properties of the cards, not of one bot's
habits.

## Why

What's in each 30-card deck (damage counts Flurry's three hits and Life Leech's damage;
healing counts Life Leech's heal):

| Hero   | Damage (one target) | Damage (all opponents) | Guard | Healing | Draw | Extra plays | Avg card value |
| ------ | ------------------- | ---------------------- | ----- | ------- | ---- | ----------- | -------------- |
| Brakka | 27                  | 0                      | 14    | 8       | 4    | 6           | 2.03           |
| Sella  | 25                  | 3                      | 12    | 6       | 7    | 7           | 2.05           |
| Mortis | **31**              | 2                      | 8     | **14**  | 7    | 5           | **2.22**       |
| Ryn    | 27                  | 0                      | 10    | 10      | 7    | 8           | **1.94**       |

("Avg card value" is the bot's rough card score from `cardValue()`.)

- **Mortis, 2 players:** the most damage _and_ the most healing in the game. Life Leech does
  both at once: a 4-point swing for one card. With one opponent, that swing decides
  games.
- **Mortis, 4 players:** two reasons. (1) All that healing keeps Mortis the healthiest
  player, so the others focus them. With leader focus switched off, Mortis rises from
  14.2% to 20.7%. (2) Mortis's damage is almost all single-target, which matters less
  against three opponents.
- **Sella:** Firestorm hits every opponent, so it gets stronger with more players. Melt
  Armor and Kindling are strong in skilled hands, which random play hid.
- **Ryn:** the lowest average card value. Many small hits and extra plays look busy but add
  up to less, and Flurry's 1-damage hits are easily soaked by guards.
- **Brakka:** guards protect against hits from every opponent, which helps more with 3–4
  players.

## Caveats

- The bot is decent, not expert. It only plans its own turn, doesn't anticipate
  opponents, and has no table politics beyond focusing the leader. Strong human players
  could shift these numbers.
- All seats use the same bot, so the results measure the cards, not a skill gap.
- The 4-player explanation for Mortis is partly tested (leader focus), partly reasoning
  (single-target damage).

## Next steps

These are options for discussion, not changes made:

- **Ryn:** needs a clear buff. For example, Lunge 2 → 3 damage on some copies, Flurry hits for
  more, or more guard.
- **Mortis:** too strong 1-on-1, weak in big games. Weakening Life Leech's heal would fix
  2-player games but hurt 4-player games further, so it probably needs a trade: less drain,
  in exchange for something that helps against several opponents.
- **First player in 2-player games:** a small compensation, such as the second player
  starting with an extra card.
- After any change, rerun this report (and ideally a stronger bot) before trusting it.
