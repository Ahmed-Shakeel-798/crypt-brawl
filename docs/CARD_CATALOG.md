# Crypt Brawl — Card Catalog

Original heroes and cards. Every deck has **30 cards**. Symbols are resolved in the
order listed (see [`GAME_RULES.md`](GAME_RULES.md) §4).

Legend: ⚔ Strike · 🛡 Guard · ✚ Mend · 📜 Draw · ⚡ Surge · ★ Power

Balance is a first pass and is expected to change after simulated play (see `TODO.md`).
Card IDs are the stable keys the `game-data` package will use.

---

## Brakka Ironhide — the Iron Warden

_Guards and endurance. Hard to bring down; hits back with her guards._

| ID                      | Card           | Copies | Symbols                                                                                                          |
| ----------------------- | -------------- | :----: | ---------------------------------------------------------------------------------------------------------------- |
| `brakka.iron-wall`      | Iron Wall      |   3    | 🛡 3                                                                                                              |
| `brakka.tower-shield`   | Tower Shield   |   2    | 🛡 2, 📜 1                                                                                                        |
| `brakka.buckler-bash`   | Buckler Bash   |   4    | ⚔ 1, 🛡 1                                                                                                         |
| `brakka.hammer-blow`    | Hammer Blow    |   5    | ⚔ 2                                                                                                              |
| `brakka.crushing-swing` | Crushing Swing |   2    | ⚔ 3                                                                                                              |
| `brakka.steady-breath`  | Steady Breath  |   3    | ✚ 2                                                                                                              |
| `brakka.rally-cry`      | Rally Cry      |   3    | ⚔ 1, ⚡                                                                                                          |
| `brakka.war-rations`    | War Rations    |   2    | ✚ 1, 📜 1                                                                                                        |
| `brakka.hold-the-line`  | Hold the Line  |   2    | 🛡 1, ⚡                                                                                                          |
| `brakka.shield-slam`    | Shield Slam    |   2    | ★ Deal damage to one opponent equal to the total durability of your guards (max 4). Your guards are not damaged. |
| `brakka.reforge`        | Reforge        |   2    | ★ Restore all your guards to full durability. Then ✚ 1.                                                          |
|                         | **Total**      | **30** |                                                                                                                  |

## Sella Cinderveil — the Ember Witch

_Burns everyone at once and melts through defences._

| ID                  | Card        | Copies | Symbols                                                             |
| ------------------- | ----------- | :----: | ------------------------------------------------------------------- |
| `sella.firebolt`    | Firebolt    |   5    | ⚔ 2                                                                 |
| `sella.spark`       | Spark       |   4    | ⚔ 1, ⚡                                                             |
| `sella.scorch`      | Scorch      |   3    | ⚔ 3                                                                 |
| `sella.ash-ward`    | Ash Ward    |   2    | 🛡 2                                                                 |
| `sella.smoke-veil`  | Smoke Veil  |   2    | 🛡 1, 📜 1                                                           |
| `sella.ember-study` | Ember Study |   3    | 📜 2                                                                |
| `sella.warm-hearth` | Warm Hearth |   2    | ✚ 2                                                                 |
| `sella.flicker`     | Flicker     |   2    | ⚡, ⚡                                                              |
| `sella.firestorm`   | Firestorm   |   3    | ★ Deal 1 damage to **each** opponent.                               |
| `sella.melt-armor`  | Melt Armor  |   2    | ★ Destroy one guard in play. Then 📜 1.                             |
| `sella.kindling`    | Kindling    |   2    | ★ Discard up to 3 cards from your hand, then draw that many plus 1. |
|                     | **Total**   | **30** |                                                                     |

## Mortis Vane — the Gravecaller

_Drains life, pulls cards back from the grave, and strips opponents' hands._

| ID                        | Card             | Copies | Symbols                                                                                   |
| ------------------------- | ---------------- | :----: | ----------------------------------------------------------------------------------------- |
| `mortis.bone-spike`       | Bone Spike       |   5    | ⚔ 2                                                                                       |
| `mortis.grave-chill`      | Grave Chill      |   3    | ⚔ 1, 📜 1                                                                                 |
| `mortis.deaths-grip`      | Death's Grip     |   2    | ⚔ 3                                                                                       |
| `mortis.bone-wall`        | Bone Wall        |   3    | 🛡 2                                                                                       |
| `mortis.rotting-ward`     | Rotting Ward     |   2    | 🛡 1, ✚ 1                                                                                  |
| `mortis.dark-mending`     | Dark Mending     |   3    | ✚ 2                                                                                       |
| `mortis.restless-dead`    | Restless Dead    |   3    | ⚔ 1, ⚡                                                                                   |
| `mortis.whispers`         | Whispers         |   2    | 📜 2                                                                                      |
| `mortis.life-leech`       | Life Leech       |   3    | ★ ⚔ 2 to one opponent. Mend equal to the HP damage dealt (not damage absorbed by guards). |
| `mortis.raise-the-fallen` | Raise the Fallen |   2    | ★ Put a card from your discard pile into your hand (not _Raise the Fallen_).              |
| `mortis.grave-pact`       | Grave Pact       |   2    | ★ Each opponent discards a random card from their hand.                                   |
|                           | **Total**        | **30** |                                                                                           |

## Ryn Quickwind — the Gale Duelist

_Chains many small plays in one turn and disrupts opponents._

| ID                   | Card           | Copies | Symbols                                                                     |
| -------------------- | -------------- | :----: | --------------------------------------------------------------------------- |
| `ryn.quick-cut`      | Quick Cut      |   5    | ⚔ 1, ⚡                                                                     |
| `ryn.lunge`          | Lunge          |   4    | ⚔ 2                                                                         |
| `ryn.double-edge`    | Double Edge    |   2    | ⚔ 2, ⚡                                                                     |
| `ryn.parry`          | Parry          |   3    | 🛡 1, ⚡                                                                     |
| `ryn.cloak-of-winds` | Cloak of Winds |   2    | 🛡 2                                                                         |
| `ryn.second-wind`    | Second Wind    |   3    | ✚ 1, ⚡                                                                     |
| `ryn.scout-ahead`    | Scout Ahead    |   2    | 📜 1, ⚡                                                                    |
| `ryn.bandage`        | Bandage        |   2    | ✚ 2                                                                         |
| `ryn.flurry`         | Flurry         |   3    | ★ Three times: deal 1 damage to an opponent (choose each time; may differ). |
| `ryn.disarm`         | Disarm         |   2    | ★ Choose an opponent; they discard a random card from their hand. Then ⚡.  |
| `ryn.tailwind`       | Tailwind       |   2    | ★ ⚡, ⚡, 📜 1.                                                             |
|                      | **Total**      | **30** |                                                                             |

---

## Symbol totals per deck (first-pass balance check)

| Hero   |      ⚔ total       | 🛡 total |    ✚ total     |          📜 total           |          ⚡ total           | ★ cards |
| ------ | :----------------: | :-----: | :------------: | :-------------------------: | :-------------------------: | :-----: |
| Brakka | 23 (+Shield Slam)  |   19    | 8 (+Reforge 2) |              4              |              5              |    4    |
| Sella  | 23 (+Firestorm ×3) |    6    |       4        | 8 (+Melt Armor 2, Kindling) |              8              |    7    |
| Mortis | 22 (+Life Leech 6) |    8    |   8 (+Leech)   |              7              |              3              |    7    |
| Ryn    |   17 (+Flurry 9)   |    7    |       7        |       2 (+Tailwind 2)       | 15 (+Disarm 2, +Tailwind 4) |    7    |

These totals are a starting point; the simulation harness in Phase 2 will report win
rates per hero and per seat so we can tune copies and values.

## Effect primitives the engine needs

Derived from the cards above (no speculative effects):

| Effect                 | Parameters                             | Used by                          |
| ---------------------- | -------------------------------------- | -------------------------------- |
| `STRIKE`               | amount, target                         | most cards                       |
| `GUARD`                | durability                             | guard cards                      |
| `MEND`                 | amount                                 | heal cards, Reforge              |
| `DRAW`                 | amount                                 | draw cards, Melt Armor, Tailwind |
| `SURGE`                | —                                      | ⚡ cards, Disarm, Tailwind       |
| `STRIKE_EACH_OPPONENT` | amount                                 | Firestorm                        |
| `STRIKE_PER_HIT`       | hits, amount                           | Flurry                           |
| `GUARD_SLAM`           | cap                                    | Shield Slam                      |
| `REPAIR_GUARDS`        | —                                      | Reforge                          |
| `DESTROY_GUARD`        | target guard                           | Melt Armor                       |
| `CYCLE_HAND`           | max, bonus                             | Kindling                         |
| `LEECH`                | amount, target                         | Life Leech                       |
| `RECOVER_FROM_DISCARD` | excludes                               | Raise the Fallen                 |
| `RANDOM_DISCARD`       | scope: each opponent / chosen opponent | Grave Pact, Disarm               |
