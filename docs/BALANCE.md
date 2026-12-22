# Balance Report

How balanced are the four heroes? Measured by simulating matches with computer players.
Current card set: **v3** (rules `engine-2+cards-v3`), December 2026.

**Short version:** v3 makes 2-player games fair. Every hero wins 47–54%, and no matchup is worse
than 42–58. With 3–4 players the heroes are much closer than before, but Brakka and Sella still
run a few points ahead of Mortis and Ryn.

## How it's measured

- **Heuristic bot:** plans its turn and scores positions with a hand-written evaluation
  function (see [`HEURISTIC_BOT.md`](HEURISTIC_BOT.md)). Beats the random bot ~85% of the
  time. **Balance decisions use this bot.**
- **Random bot:** plays a random card with random choices. Kept for comparison: it plays
  badly, so it overrates simple cards and underrates cards that need timing.
- Every seat at a table is played by the same bot, heroes are drawn at random for each
  match, and every match has a fixed seed, so the numbers can be reproduced exactly:

```bash
pnpm --filter @crypt-brawl/simulator report 20000 --bot heuristic   # ~15–20 minutes
pnpm --filter @crypt-brawl/simulator report 20000                   # random bot, ~1 minute
```

20,000 matches per table size, so each win rate is accurate to about ±1 percentage point.

## v3 results (heuristic bot)

Win rate per hero. Fair is 50% with 2 players, 33.3% with 3 and 25% with 4.

| Hero   | 2 players (v2 → **v3**) | 3 players (v2 → **v3**) | 4 players (v2 → **v3**) |
| ------ | ----------------------- | ----------------------- | ----------------------- |
| Brakka | 38.2% → **49.3%**       | 43.8% → **40.7%**       | 32.0% → **31.8%**       |
| Sella  | 60.6% → **47.5%**       | 53.8% → **39.1%**       | 44.9% → **30.1%**       |
| Mortis | 83.5% → **49.3%**       | 23.5% → **25.2%**       | 14.2% → **17.4%**       |
| Ryn    | 18.2% → **53.9%**       | 12.3% → **28.4%**       | 8.9% → **20.6%**        |

### 2-player head to head

Each cell is the row hero's win rate against the column hero (v2 ranged from 8% to 92%).

|        | Brakka | Sella | Mortis | Ryn   |
| ------ | ------ | ----- | ------ | ----- |
| Brakka | —      | 46.0% | 54.0%  | 48.3% |
| Sella  | 54.0%  | —     | 46.1%  | 42.3% |
| Mortis | 46.0%  | 53.9% | —      | 47.8% |
| Ryn    | 51.7%  | 57.7% | 52.2%  | —     |

### Who goes first

| Players | v2    | v3        | Fair |
| ------- | ----- | --------- | ---- |
| 2       | 59.7% | **56.2%** | 50%  |
| 3       | 33.9% | 33.3%     | 33%  |
| 4       | 25.3% | 25.6%     | 25%  |

## What changed in v3

| Hero   | Change                                                                                         | Why                                                        |
| ------ | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Ryn    | **Cloak of Winds:** 🛡 2 → 🛡 2, ⚡ (play another card)                                          | Ryn was weakest everywhere; fits Ryn's tempo theme         |
| Mortis | **Life Leech:** deal 2, heal what they lost → deal 1 and heal what they lost, then deal 1 more | Halves the healing: it was a 4-point swing in 1-on-1 games |
| Mortis | **Rotting Ward:** 🛡 1, ✚ 1 → 🛡 2, ✚ 1                                                          | More survival when several players attack                  |
| Mortis | Bone Spike 5 → 2, Bone Wall 3 → 5, Grave Pact 2 → 3                                            | Less single-target damage, more armour and area damage     |
| Brakka | Crushing Swing 2 → 4, Hammer Blow 6 → 4                                                        | Harder hits for 1-on-1 games, without adding more guards   |
| Rule   | **R-5.1:** in a 2-player match the first player skips their first draw                         | Going first won ~60% of 2-player games                     |

Sella needed no card change: she came back into line once the others were fixed.

## How the changes were found

About 30 combinations were tested with the heuristic bot (1,500–3,000 matches per table size
each), changing one thing at a time, then combining. What that taught:

- **"Play another card" (⚡) is the strongest effect in the game.** Giving Ryn three more ⚡ took
  Ryn from 18% to 84%. One extra ⚡ (Cloak of Winds) was enough. Brakka variants with stronger
  Rally Cry or Buckler Bash went to 72–78%.
- **Guards beat area damage.** Replacing a Sella Firestorm with a guard made her _stronger_.
  Guards also scale with the number of attackers, which is why Brakka (the guard hero) does
  relatively better with 3–4 players.
- **Life Leech drove Mortis's 1-on-1 dominance.** With 2 copies Mortis still won 67–77% of
  2-player games; halving its healing fixed that while keeping the card.
- **Mortis is a trade-off.** Every change that helped Mortis with 4 players (more healing or
  guards) also made them dominant 1-on-1 again. v3 favours fair 2-player games.
- **The second player starting with an extra card** fixed the first-player edge but threw hero
  balance off (Mortis back to 63%). Skipping the first player's draw didn't.

## Is it the game, or the bot?

The bot's weights are judgement calls, so the v3 set was also tested with two very different
play styles (3,000 / 2,000 / 1,500 matches):

| Style      | What changes                            | 2p: Brakka | Sella | Mortis | Ryn   | 4p: Brakka | Sella | Mortis | Ryn   |
| ---------- | --------------------------------------- | ---------- | ----- | ------ | ----- | ---------- | ----- | ------ | ----- |
| Aggressive | values damage more, its own safety less | 55.2%      | 46.2% | 47.8%  | 50.8% | 37.3%      | 31.8% | 14.6%  | 16.3% |
| Defensive  | values HP and guards much more          | 43.6%      | 49.6% | 57.4%  | 49.5% | 33.3%      | 25.3% | 12.9%  | 28.5% |

2-player games stay within 43–57% for every hero in both styles. The 3–4 player pattern
(Mortis low) holds too, so that's a property of the cards, not of one bot's habits.

## v3 with the random bot

| Hero   | 2 players | 3 players | 4 players |
| ------ | --------- | --------- | --------- |
| Brakka | 60.0%     | 35.2%     | 24.9%     |
| Sella  | 31.1%     | 23.5%     | 17.5%     |
| Mortis | 25.1%     | 23.3%     | 19.2%     |
| Ryn    | 83.5%     | 51.3%     | 38.5%     |

Random play rates Ryn very highly, because Ryn's simple hits and extra plays work even when
played carelessly. That's the same distortion that hid v2's problems, so these numbers aren't
used for balance. It does suggest Ryn is the most forgiving hero for new players, which is
worth watching in real games.

## Caveats

- The bot is decent, not expert: it plans only its own turn and doesn't anticipate opponents.
- With 3–4 players, Brakka and Sella still run 4–7 points high and Mortis 5–8 points low.
- Simulations can't replace people. The next step is playtesting v3 with real players.

## v2, for reference

The report that started this (heuristic bot, 20,000 matches per table size): Mortis won
83.5% of 2-player games and Ryn 18.2%; the 2-player head-to-head ranged from 7.6% (Ryn vs
Mortis) to 92.4% (Mortis vs Ryn); going first won 59.7% of 2-player games. The random bot had
shown the opposite picture (Ryn strongest at 60.7%, Sella weakest at 40.5%).
