# Crypt Brawl — Card Catalog

Original heroes and cards. Every deck has **30 cards**. Symbols are resolved in the
order listed (see [`GAME_RULES.md`](GAME_RULES.md) §4).

Legend: ⚔ Strike · 🛡 Guard · ✚ Mend · 📜 Draw · ⚡ Surge · ★ Power

Balance version **v3**, tuned with simulated matches (see [Balance log](#balance-log)).
Card IDs are the stable keys used by the `game-data` package; a test fails if this
document and the data disagree.

---

## Brakka Ironhide — the Iron Warden

_Guards and endurance. Hard to bring down; hits back with her guards._

| ID                      | Card           | Copies | Symbols                                                                                                          |
| ----------------------- | -------------- | :----: | ---------------------------------------------------------------------------------------------------------------- |
| `brakka.iron-wall`      | Iron Wall      |   1    | 🛡 3                                                                                                              |
| `brakka.tower-shield`   | Tower Shield   |   2    | 🛡 2, 📜 1                                                                                                        |
| `brakka.buckler-bash`   | Buckler Bash   |   5    | ⚔ 1, 🛡 1                                                                                                         |
| `brakka.hammer-blow`    | Hammer Blow    |   4    | ⚔ 2                                                                                                              |
| `brakka.crushing-swing` | Crushing Swing |   4    | ⚔ 3                                                                                                              |
| `brakka.steady-breath`  | Steady Breath  |   2    | ✚ 2                                                                                                              |
| `brakka.rally-cry`      | Rally Cry      |   4    | ⚔ 1, ⚡                                                                                                          |
| `brakka.war-rations`    | War Rations    |   2    | ✚ 1, 📜 1                                                                                                        |
| `brakka.hold-the-line`  | Hold the Line  |   2    | 🛡 1, ⚡                                                                                                          |
| `brakka.shield-slam`    | Shield Slam    |   2    | ★ Deal damage to one opponent equal to the total durability of your guards (max 4). Your guards are not damaged. |
| `brakka.reforge`        | Reforge        |   2    | ★ Restore all your guards to full durability. Then heal 1.                                                       |
|                         | **Total**      | **30** |                                                                                                                  |

## Sella Cinderveil — the Ember Witch

_Burns everyone at once and melts through defences._

| ID                  | Card        | Copies | Symbols                                                             |
| ------------------- | ----------- | :----: | ------------------------------------------------------------------- |
| `sella.firebolt`    | Firebolt    |   6    | ⚔ 2                                                                 |
| `sella.spark`       | Spark       |   4    | ⚔ 1, ⚡                                                             |
| `sella.scorch`      | Scorch      |   3    | ⚔ 3                                                                 |
| `sella.ash-ward`    | Ash Ward    |   3    | 🛡 2                                                                 |
| `sella.smoke-veil`  | Smoke Veil  |   3    | 🛡 2, 📜 1                                                           |
| `sella.ember-study` | Ember Study |   1    | 📜 2, ⚡                                                            |
| `sella.warm-hearth` | Warm Hearth |   3    | ✚ 2                                                                 |
| `sella.flicker`     | Flicker     |   1    | ⚡, ⚡                                                              |
| `sella.firestorm`   | Firestorm   |   3    | ★ Deal 1 damage to each opponent.                                   |
| `sella.melt-armor`  | Melt Armor  |   2    | ★ Destroy one guard in play. Then draw a card.                      |
| `sella.kindling`    | Kindling    |   1    | ★ Discard up to 3 cards from your hand, then draw that many plus 1. |
|                     | **Total**   | **30** |                                                                     |

## Mortis Vane — the Gravecaller

_Drains life, pulls cards back from the grave, and curses every opponent at once._

| ID                        | Card             | Copies | Symbols                                                                                            |
| ------------------------- | ---------------- | :----: | -------------------------------------------------------------------------------------------------- |
| `mortis.bone-spike`       | Bone Spike       |   2    | ⚔ 2                                                                                                |
| `mortis.grave-chill`      | Grave Chill      |   3    | ⚔ 2, 📜 1                                                                                          |
| `mortis.deaths-grip`      | Death's Grip     |   2    | ⚔ 3                                                                                                |
| `mortis.bone-wall`        | Bone Wall        |   5    | 🛡 2                                                                                                |
| `mortis.rotting-ward`     | Rotting Ward     |   2    | 🛡 2, ✚ 1                                                                                           |
| `mortis.dark-mending`     | Dark Mending     |   3    | ✚ 2                                                                                                |
| `mortis.restless-dead`    | Restless Dead    |   3    | ⚔ 1, ⚡                                                                                            |
| `mortis.whispers`         | Whispers         |   2    | 📜 2, ⚡                                                                                           |
| `mortis.life-leech`       | Life Leech       |   3    | ★ Deal 1 damage to one opponent and heal as much HP as they lost. Then deal 1 more damage to them. |
| `mortis.raise-the-fallen` | Raise the Fallen |   2    | ★ Put a card from your discard pile into your hand (not Raise the Fallen).                         |
| `mortis.grave-pact`       | Grave Pact       |   3    | ★ Deal 1 damage to each opponent. Then each opponent discards a random card from their hand.       |
|                           | **Total**        | **30** |                                                                                                    |

## Ryn Quickwind — the Gale Duelist

_Chains many small plays in one turn and disrupts opponents._

| ID                   | Card           | Copies | Symbols                                                                                   |
| -------------------- | -------------- | :----: | ----------------------------------------------------------------------------------------- |
| `ryn.quick-cut`      | Quick Cut      |   3    | ⚔ 1, ⚡                                                                                   |
| `ryn.lunge`          | Lunge          |   6    | ⚔ 2                                                                                       |
| `ryn.double-edge`    | Double Edge    |   2    | ⚔ 3                                                                                       |
| `ryn.parry`          | Parry          |   3    | 🛡 2                                                                                       |
| `ryn.cloak-of-winds` | Cloak of Winds |   2    | 🛡 2, ⚡                                                                                   |
| `ryn.second-wind`    | Second Wind    |   4    | ✚ 1, 📜 1                                                                                 |
| `ryn.scout-ahead`    | Scout Ahead    |   2    | 📜 1, ⚡                                                                                  |
| `ryn.bandage`        | Bandage        |   3    | ✚ 2                                                                                       |
| `ryn.flurry`         | Flurry         |   2    | ★ Three times: deal 1 damage to an opponent (choose each time; may differ).               |
| `ryn.disarm`         | Disarm         |   2    | ★ Choose an opponent; they discard a random card from their hand. Then play another card. |
| `ryn.tailwind`       | Tailwind       |   1    | ★ Play another card. Then draw a card.                                                    |
|                      | **Total**      | **30** |                                                                                           |

---

## Symbol totals per deck

Basic symbols only (power cards counted separately). Generated from the card data.

| Hero   | ⚔ total | 🛡 total | ✚ total | 📜 total | cards with ⚡ | ★ cards |
| ------ | :-----: | :-----: | :-----: | :------: | :-----------: | :-----: |
| Brakka |   29    |   14    |    6    |    4     |       6       |    4    |
| Sella  |   25    |   12    |    6    |    5     |       6       |    6    |
| Mortis |   19    |   14    |    8    |    7     |       5       |    8    |
| Ryn    |   21    |   10    |   10    |    6     |       7       |    5    |

## Effect primitives the engine needs

Derived from the cards above (no speculative effects):

| Effect                 | Parameters                             | Used by                          |
| ---------------------- | -------------------------------------- | -------------------------------- |
| `STRIKE`               | amount, target                         | most cards                       |
| `GUARD`                | durability                             | guard cards                      |
| `MEND`                 | amount                                 | heal cards, Reforge              |
| `DRAW`                 | amount                                 | draw cards, Melt Armor, Tailwind |
| `SURGE`                | —                                      | ⚡ cards, Disarm, Tailwind       |
| `STRIKE_EACH_OPPONENT` | amount                                 | Firestorm, Grave Pact            |
| `STRIKE_PER_HIT`       | hits, amount                           | Flurry                           |
| `GUARD_SLAM`           | cap                                    | Shield Slam                      |
| `REPAIR_GUARDS`        | —                                      | Reforge                          |
| `DESTROY_GUARD`        | target guard                           | Melt Armor                       |
| `CYCLE_HAND`           | max, bonus                             | Kindling                         |
| `LEECH`                | amount, target                         | Life Leech                       |
| `RECOVER_FROM_DISCARD` | excludes                               | Raise the Fallen                 |
| `RANDOM_DISCARD`       | scope: each opponent / chosen opponent | Grave Pact, Disarm               |

---

## Balance log

v1 and v2 were tuned with the random-play simulator: bots that pick a random card and random
legal choices. From v3 on, balance is tuned with the heuristic bot, which plays sensibly
(see [`BALANCE.md`](BALANCE.md) and [`HEURISTIC_BOT.md`](HEURISTIC_BOT.md)).

### v1 → v2

v1 had two structural problems:

- **Ryn won 96–99% of matches.** 19 of 30 Ryn cards gave a ⚡ back, so Ryn played about
  3 cards a turn while everyone else played 1.1–1.3.
- **Every matchup was lopsided (up to 98–2).** Healing and guards cancelled most damage, so
  games became long grinds where any small edge in net damage almost always won. Cards that
  only drew cards cost a whole turn for no immediate effect.

Changes in v2:

| Hero   | Change                                                                                                                                                                                              |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brakka | Iron Wall 3 → 1, Steady Breath 3 → 2; Hammer Blow 5 → 6, Rally Cry 3 → 4, Buckler Bash 4 → 5                                                                                                        |
| Sella  | Ember Study gains ⚡ (3 → 1 copies); Smoke Veil 🛡 1 → 🛡 2 (2 → 3 copies); Firebolt 5 → 6; Ash Ward 2 → 3; Warm Hearth 2 → 3; Flicker 2 → 1; Kindling 2 → 1                                          |
| Mortis | Whispers gains ⚡; Grave Chill ⚔ 1 → ⚔ 2; Grave Pact also deals 1 damage to each opponent                                                                                                           |
| Ryn    | Parry loses ⚡ (🛡 1 → 🛡 2); Second Wind ⚡ → 📜 1 (3 → 4 copies); Double Edge ⚔ 2 ⚡ → ⚔ 3; Quick Cut 5 → 3; Lunge 4 → 6; Bandage 2 → 3; Flurry 3 → 2; Tailwind ⚡ ⚡ 📜 1 → ⚡ 📜 1 (2 → 1 copies) |

### v2 results (20,000 matches per table size)

| Hero   | 2 players (expected 50%) | 3 players (33%) | 4 players (25%) |
| ------ | :----------------------: | :-------------: | :-------------: |
| Brakka |          49.4%           |      35.3%      |      26.1%      |
| Sella  |          40.5%           |      30.6%      |      23.4%      |
| Mortis |          49.4%           |      30.7%      |      23.2%      |
| Ryn    |          60.7%           |      36.7%      |      27.4%      |

Average match length: 31 turns (2 players), 46 (3), 61 (4). Going first wins 56% of
2-player matches (51% in v1, because v2 games are shorter); see the open question in `TODO.md`.

### v2 → v3

The heuristic bot showed v2 was far from balanced once the bots played well: Mortis won 83.5%
of 2-player games and Ryn 18.2%. Changes in v3:

| Hero   | Change                                                                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Brakka | Crushing Swing 2 → 4, Hammer Blow 6 → 4                                                                                                                                              |
| Sella  | No change                                                                                                                                                                            |
| Mortis | Life Leech deals 1 and heals what the target lost, then deals 1 more (was: deal 2, heal what they lost); Rotting Ward 🛡 1 → 🛡 2; Bone Spike 5 → 2, Bone Wall 3 → 5, Grave Pact 2 → 3 |
| Ryn    | Cloak of Winds 🛡 2 → 🛡 2, ⚡                                                                                                                                                         |
| Rules  | R-5.1: in a 2-player match the first player skips their first draw                                                                                                                   |

### v3 results (heuristic bot, 20,000 matches per table size)

| Hero   | 2 players (expected 50%) | 3 players (33%) | 4 players (25%) |
| ------ | :----------------------: | :-------------: | :-------------: |
| Brakka |          49.3%           |      40.7%      |      31.8%      |
| Sella  |          47.5%           |      39.1%      |      30.1%      |
| Mortis |          49.3%           |      25.2%      |      17.4%      |
| Ryn    |          53.9%           |      28.4%      |      20.6%      |

Going first wins 56.2% of 2-player matches. Full details, the head-to-head table and the tuning
process are in [`BALANCE.md`](BALANCE.md).
