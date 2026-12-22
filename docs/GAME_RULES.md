# Crypt Brawl — Game Rules

> **Crypt Brawl** is an original fast-paced free-for-all card
> game for 2–4 players: every hero, card, name and number here is our own.
> This document is the source of truth for the game engine. If the engine and this
> document disagree, one of them is a bug.

Rule IDs (`R-x.y`) are referenced from engine tests.

---

## 1. Overview

Each player controls one hero with their own 30-card deck. On your turn you draw a
card and play cards to strike your opponents, raise guards, heal, and draw more.
Heroes reduced to 0 hit points are knocked out. **The last hero standing wins.**

## 2. Components (per hero)

| Component    | Detail                                                  |
| ------------ | ------------------------------------------------------- |
| Hero         | Name, title, starting/maximum HP of **10**              |
| Deck         | **30 cards** (see [`CARD_CATALOG.md`](CARD_CATALOG.md)) |
| Draw pile    | Hidden, owned by the hero                               |
| Discard pile | Public, owned by the hero                               |
| Guards zone  | Public; guard cards currently in play                   |

## 3. Setup

- **R-3.1** A match has 2–4 players. Each picks a **different** hero.
- **R-3.2** Each hero starts at **10 HP**. HP can never exceed **10**.
- **R-3.3** Each player shuffles their own deck to form their draw pile, then draws **3** cards.
- **R-3.4** Seat order is the order players joined the room. The **first player is chosen
  at random** by the server. Play proceeds in seat order, wrapping around.

## 4. Card anatomy

Every card has a **name**, belongs to one **hero**, and carries one or more **symbols**,
resolved **top to bottom (in the order listed)**.

| Symbol | Name         | Effect                                                                                      |
| ------ | ------------ | ------------------------------------------------------------------------------------------- |
| ⚔ n    | **Strike n** | Deal _n_ damage to **one opponent** of your choice (see §7).                                |
| 🛡 n    | **Guard n**  | After this card resolves, it stays in front of you as a guard with _n_ durability (see §8). |
| ✚ n    | **Mend n**   | Heal _n_ HP, up to the maximum of 10.                                                       |
| 📜 n   | **Draw n**   | Draw _n_ cards.                                                                             |
| ⚡     | **Surge**    | **+1 play** this turn: you play one more card (see §5 and the walkthrough in §14).          |
| ★      | **Power**    | A hero-specific effect, written on the card.                                                |

## 5. Turn structure

- **R-5.1 Start of turn:** the active player draws **1** card. Their plays remaining is set to **1**.
  Exception: in a **2-player** match, the first player does **not** draw on the very first turn
  of the match (going first is otherwise a big advantage with only two players).
- **R-5.2 Play step:** while plays remaining > 0, the active player **must** play one card
  from their hand. Playing a card reduces plays remaining by 1, then the card's symbols
  resolve in order. Each ⚡ Surge adds 1 to plays remaining.
- **R-5.3** Passing is not allowed: a card must be played if one is in hand and a play remains.
  The R-6.1 refill guarantees the active player always has a card while a play remains.
- **R-5.4 End of turn:** when plays remaining reaches 0 (after the card resolves), the turn
  passes to the next non-knocked-out player in seat order.
- **R-5.5** A card whose choices cannot be made (e.g. _Melt Armor_ with no guards in play,
  _Raise the Fallen_ with an empty discard pile) may still be played; the impossible parts
  simply do nothing.
- **R-5.6 How Surge counts:** plays remaining is a counter. Playing a card spends 1; each ⚡
  on that card (or granted by its Power) adds 1 back. A card with ⚡ ⚡ therefore leaves you
  with **one more** play than before you played it. Unused plays never carry over to a
  later turn, and Surge on another player's card has no effect on you.
- **R-5.7 Nothing to play:** if the active player has plays remaining but no cards in hand
  even after the R-6.1 refill (their draw and discard piles are both empty), their turn ends.
  A player who starts a turn with no card to play is skipped. (Every deck has enough
  non-guard cards that this cannot normally happen; the rule exists so a match can never stall.)

## 6. Drawing and decks

- **R-6.1 Empty hand refill:** after any card finishes resolving, every non-knocked-out player
  whose hand is **empty** immediately draws **2** cards (active player first, then seat order).
- **R-6.2 Reshuffle:** when a player must draw and their draw pile is empty, they shuffle
  their discard pile to form a new draw pile, then continue drawing.
- **R-6.3** If both draw pile and discard pile are empty, the remaining draws are lost.
- **R-6.4** There is **no hand size limit**.
- **R-6.5** Played cards go to their **owner's** discard pile after resolving, unless they
  became a guard (R-8.1).

## 7. Damage

- **R-7.1** Damage dealt to a hero is absorbed by that hero's guards first, **oldest guard
  first**. Each point of damage removes 1 durability.
- **R-7.2** A guard reduced to 0 durability is **destroyed** and goes to its owner's discard pile.
  Remaining damage **carries over** to the next guard, then to the hero's HP.
- **R-7.3** "HP damage" means damage that actually reduced HP (after guards). It can never
  exceed the HP the target had left. Some powers care about this (e.g. _Life Leech_).
- **R-7.4** Effects that "destroy a guard" remove it regardless of durability.
- **R-7.5** Heroes never damage themselves; Strike always targets an opponent.

## 8. Guards

- **R-8.1** A card with a 🛡 symbol stays in its owner's guards zone after resolving, with
  durability equal to its Guard value. Its other symbols still resolve normally.
- **R-8.2** Damage to a guard persists between turns. Guards do not heal unless a card says so
  (e.g. _Reforge_).
- **R-8.3** A player may have any number of guards.

## 9. Knockouts and winning

- **R-9.1** A hero at **0 HP** is immediately **knocked out**. Their hand, draw pile, discard
  pile and guards leave the game. They take no more turns and cannot be targeted.
- **R-9.2** If the active player knocks out every remaining opponent, they win immediately,
  even with plays remaining.
- **R-9.3** If a player **leaves** the match, or stays **disconnected** past the forfeit
  timeout (**60 seconds**, configurable), they are knocked out (forfeit).
- **R-9.4** When one hero remains, the match ends and that player wins. Because heroes never
  damage themselves, the active player always survives their own turn, so there is
  always exactly one winner.

## 10. Choices and targeting

All choices are made by the player who played the card and are sent with the play
action, so a card resolves in one step:

| Choice                       | Used by                                 |
| ---------------------------- | --------------------------------------- |
| Target opponent (per Strike) | Strike, Life Leech, Shield Slam, Disarm |
| Target per hit               | Flurry (3 separate hits, may differ)    |
| Target guard (any player's)  | Melt Armor                              |
| Cards in own hand            | Kindling                                |
| Card in own discard pile     | Raise the Fallen                        |

- **R-10.1** If a card has several Strike symbols, they all hit the same chosen opponent.
- **R-10.2** If a choice is invalid (knocked-out target, card not in hand, etc.) the server
  rejects the action and nothing changes. Choices a card does not use are also rejected.
- **R-10.3** Choosing a guard for _Melt Armor_ and a card for _Raise the Fallen_ is optional;
  without a choice, that part of the card does nothing. Targets for Strikes and Flurry hits
  are always required.

## 11. Hidden information

- **R-11.1** Public: every hero's HP, guards and their durability, discard piles, hand
  **sizes**, draw pile **sizes**, whose turn it is, plays remaining, and every resolved card.
- **R-11.2** Private: the cards in a player's hand (visible only to that player).
- **R-11.3** Hidden from everyone: draw pile order and random results until revealed.
  Cards discarded at random by an opponent's power are revealed when discarded.

## 12. Hero powers summary

Full card text lives in [`CARD_CATALOG.md`](CARD_CATALOG.md).

| Hero                                  | Style                              | Powers                                   |
| ------------------------------------- | ---------------------------------- | ---------------------------------------- |
| **Brakka Ironhide**, the Iron Warden  | Guards and endurance               | Shield Slam, Reforge                     |
| **Sella Cinderveil**, the Ember Witch | Area damage, guard breaking        | Firestorm, Melt Armor, Kindling          |
| **Mortis Vane**, the Gravecaller      | Drain, recursion, discard pressure | Life Leech, Raise the Fallen, Grave Pact |
| **Ryn Quickwind**, the Gale Duelist   | Tempo and chained plays            | Flurry, Disarm, Tailwind                 |

## 13. Edge cases (decided)

- **E1** Strike on an opponent whose guards absorb all damage: no HP is lost; Life Leech heals 0.
- **E2** Firestorm hits each opponent separately, each through their own guards.
- **E3** Melt Armor may target your own guard (rarely useful, but legal).
- **E4** Raise the Fallen cannot take another _Raise the Fallen_.
- **E5** Kindling with 0 cards chosen still draws 1.
- **E6** Grave Pact / Disarm on a player with an empty hand does nothing to them; the R-6.1
  refill then applies to anyone left with an empty hand.
- **E7** Mend at full HP does nothing (no overheal).
- **E8** Shield Slam's damage uses guard durability **at the moment it resolves**; it is capped at 4.
- **E9** A player knocked out mid-resolution is skipped by any remaining effects of that card.

## 14. Example play

Worked examples of the rules above. Each scenario lists the state before, every step in
order with the rule that applies, and the state after. These are written so they can be
turned directly into engine tests.

Notation: **HP** = hit points. Guards are listed oldest first as `Card (durability)`.
**Plays** = plays remaining.

### Scenario 1 — Setup and a first turn with Surge

Three players: **Brakka** (seat 1), **Sella** (seat 2), **Ryn** (seat 3). Everyone is at 10 HP
and draws 3 cards (R-3.3). The server picks **Sella** to go first (R-3.4).

Sella's hand: Spark, Firebolt, Ember Study.

| Step | What happens                                                       | Rule  | Plays | Result                               |
| ---- | ------------------------------------------------------------------ | ----- | :---: | ------------------------------------ |
| 1    | Start of turn: Sella draws 1 (Warm Hearth).                        | R-5.1 |   1   | Hand: 4 cards                        |
| 2    | Plays **Spark** (⚔ 1, ⚡) targeting Ryn. Playing spends 1 play.    | R-5.2 |   0   |                                      |
| 3    | ⚔ 1 → Ryn has no guards.                                           | R-7.1 |   0   | Ryn 10 → **9** HP                    |
| 4    | ⚡ → +1 play.                                                      | R-5.6 |   1   |                                      |
| 5    | Plays **Firebolt** (⚔ 2) targeting Brakka.                         | R-5.2 |   0   | Brakka 10 → **8** HP                 |
| 6    | Plays remaining is 0 → turn passes to the next seat, Ryn (seat 3). | R-5.4 |   —   | Sella holds Ember Study, Warm Hearth |

### Scenario 2 — Chaining Surges until the hand runs out

Ryn's turn. Ryn's hand after the start-of-turn draw: **Quick Cut, Quick Cut, Disarm**.
Brakka is at 8 HP; Sella is at 10 HP holding 2 cards; nobody has guards.

| Step | What happens                                                                     | Rule  | Plays | Ryn's hand |
| ---- | -------------------------------------------------------------------------------- | ----- | :---: | :--------: |
| 1    | Start of turn.                                                                   | R-5.1 |   1   |     3      |
| 2    | **Quick Cut** (⚔ 1, ⚡) on Sella → Sella 10 → 9. ⚡ +1.                          | R-5.6 |   1   |     2      |
| 3    | **Quick Cut** (⚔ 1, ⚡) on Brakka → Brakka 8 → 7. ⚡ +1.                         | R-5.6 |   1   |     1      |
| 4    | **Disarm** on Sella → she discards 1 of her 2 cards at random (revealed). ⚡ +1. | R-5.6 |   1   |     0      |
| 5    | Ryn's hand is empty after a card resolved → Ryn draws 2 (Lunge, Bandage).        | R-6.1 |   1   |     2      |
| 6    | **Lunge** (⚔ 2) on Brakka → 7 → 5. No ⚡.                                        |       |   0   |     1      |
| 7    | Turn ends with Bandage still in hand.                                            | R-5.4 |   —   |     1      |

Takeaway: Surge cards cost nothing to play (spend 1, get 1 back), so a hand full of ⚡ can be
played out entirely, and the empty-hand refill keeps the chain going.

### Scenario 3 — Guards absorb damage and it carries over

Brakka is at 6 HP with guards **Hold the Line (1), Iron Wall (3)** — Hold the Line was played first.
Sella plays **Scorch** (⚔ 3) on Brakka.

| Step | What happens                                                                              | Rule         | Brakka's guards | Brakka HP |
| ---- | ----------------------------------------------------------------------------------------- | ------------ | --------------- | :-------: |
| 1    | 1st damage → oldest guard, Hold the Line 1 → 0 → **destroyed**, goes to Brakka's discard. | R-7.1, R-7.2 | Iron Wall (3)   |     6     |
| 2    | 2nd and 3rd damage carry over → Iron Wall 3 → 1.                                          | R-7.2        | Iron Wall (1)   |     6     |

No HP lost. Next turn, Ryn plays **Lunge** (⚔ 2) on Brakka: Iron Wall 1 → 0 → destroyed, the
remaining 1 damage carries through → Brakka 6 → **5** HP.

### Scenario 4 — Life Leech against guards

Mortis is at 5 HP and plays **Life Leech**: deal 1 damage and heal as much HP as the target
lost, then deal 1 more damage. Guards absorb each point first.

| Target       | Target's guards    | Damage to guards |  HP damage   | Mortis heals | Mortis HP |
| ------------ | ------------------ | :--------------: | :----------: | :----------: | :-------: |
| Sella, 7 HP  | none               |        0         | 2 → Sella 5  |      1       |     6     |
| Brakka, 5 HP | Iron Wall (1)      |  1 (destroyed)   | 1 → Brakka 4 |      0       |     5     |
| Ryn, 9 HP    | Cloak of Winds (2) |  2 (destroyed)   |      0       |      0       |     5     |

Guards always soak Life Leech first (no card in the current set bypasses guards), so the best
Leech target is usually an unguarded opponent (R-7.3, E1).

### Scenario 5 — Shield Slam uses your own guards

Brakka has guards **Iron Wall (2), Tower Shield (2)** — total durability 4. Brakka plays
**Shield Slam** on Ryn, who has **Parry (1)**.

1. Damage = total durability of Brakka's guards = 4, capped at 4 → **4** (E8).
2. Brakka's guards are **not** damaged; they stay Iron Wall (2), Tower Shield (2).
3. Ryn's Parry absorbs 1 → destroyed; 3 carries over → Ryn 10 → **7** HP.

If Brakka had guards totalling 6, Shield Slam would still deal 4.

### Scenario 6 — Grave Pact, random discards and refills

Mortis plays **Grave Pact** with two opponents: Sella (10 HP) holds **1** card, Ryn (10 HP,
guard Parry (2)) holds **3**.

1. 1 damage to each opponent, in seat order (E2): Sella 10 → **9**; Ryn's Parry absorbs it → Parry (1).
2. Sella discards a random card — her only card, Ember Study. It is revealed to everyone (R-11.3).
3. Ryn discards one of his 3 cards at random (revealed). Ryn keeps 2.
4. Grave Pact has finished resolving → empty-hand check for every player (R-6.1):
   Sella's hand is empty → she draws **2** right away, even though it's not her turn.

### Scenario 7 — Running out of cards (reshuffle)

Ryn plays **Quick Cut**, his last card. His draw pile has **1** card; his discard pile has 12;
he has a guard, Parry, in play.

1. Quick Cut resolves (⚔ 1, ⚡) and goes to the discard pile, which now holds 13 cards.
2. Ryn's hand is empty → he must draw 2 (R-6.1). He draws the 1 card from the draw pile.
3. Draw pile is empty → shuffle the 13 discarded cards into a new draw pile (R-6.2).
4. Draw the 2nd card from the new pile. Ryn still has a play left (from ⚡) and 2 cards.

Guards in play are **not** shuffled back — only the discard pile is.

### Scenario 8 — Knockouts and an immediate win

Three players left: Sella (active, 4 HP), Brakka (1 HP, no guards), Ryn (1 HP, guard Parry (1)).
Sella's hand: **Spark, Firestorm**.

| Step | What happens                                                                           | Rule         | Plays |
| ---- | -------------------------------------------------------------------------------------- | ------------ | :---: |
| 1    | **Spark** (⚔ 1, ⚡) on Ryn → Parry absorbs it and is destroyed. Ryn stays at 1. ⚡ +1. | R-7.1        |   1   |
| 2    | **Firestorm** → 1 damage to each opponent separately (E2).                             |              |   0   |
| 3    | Brakka 1 → 0 → **knocked out**. Brakka's hand, piles and guards leave the game.        | R-9.1        |       |
| 4    | Ryn 1 → 0 → **knocked out**.                                                           | R-9.1        |       |
| 5    | Sella is the last hero standing → **Sella wins** immediately.                          | R-9.2, R-9.4 |       |

Had Sella played Firestorm first, Parry would have saved Ryn, and with no ⚡ on Firestorm her
turn would have ended there, leaving Ryn alive — order matters.

### Scenario 9 — Melt Armor and Kindling

Sella's turn, plays 1. Brakka has guards **Iron Wall (3), Buckler Bash (1)**.

1. **Melt Armor** → Sella chooses Brakka's Iron Wall → destroyed regardless of durability (R-7.4).
   Then 📜 1. Plays 0 → turn ends.

Next turn, Sella's hand is Scorch, Ash Ward, Warm Hearth, Spark and she plays **Kindling**:

1. She chooses to discard Ash Ward and Warm Hearth (2 cards, up to 3 allowed).
2. Draws 2 + 1 = **3** cards. With 0 chosen she would still draw 1 (E5).

### Scenario 10 — Disconnect and forfeit

It's Ryn's turn in a 3-player match and Ryn's connection drops.

1. The server marks Ryn as disconnected and starts a **60-second** forfeit timer (R-9.3).
   Other players see Ryn as "reconnecting…". The match waits.
2. **If Ryn reconnects within 60 s:** the timer stops, Ryn receives the current state and
   continues the same turn with the same plays remaining.
3. **If not:** Ryn is knocked out (forfeit). His cards and guards leave the game, and the turn
   passes to the next player in seat order. If only one hero remains, that player wins.

Leaving the room on purpose is an immediate forfeit, with no timer.

## 15. Glossary

- **Active player** — the player whose turn it is.
- **Opponent** — any other hero not knocked out.
- **Guard** — a card in the guards zone with durability.
- **Plays remaining** — how many more cards the active player must play this turn.
