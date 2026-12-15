# Crypt Brawl — Game Rules

> **Crypt Brawl** is a working title. It is an original fast-paced free-for-all card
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

| Component   | Detail                                             |
|-------------|----------------------------------------------------|
| Hero        | Name, title, starting/maximum HP of **10**         |
| Deck        | **30 cards** (see [`CARD_CATALOG.md`](CARD_CATALOG.md)) |
| Draw pile   | Hidden, owned by the hero                          |
| Discard pile| Public, owned by the hero                          |
| Guards zone | Public; guard cards currently in play              |

## 3. Setup

- **R-3.1** A match has 2–4 players. Each picks a **different** hero.
- **R-3.2** Each hero starts at **10 HP**. HP can never exceed **10**.
- **R-3.3** Each player shuffles their own deck to form their draw pile, then draws **3** cards.
- **R-3.4** Seat order is the order players joined the room. The **first player is chosen
  at random** by the server. Play proceeds in seat order, wrapping around.

## 4. Card anatomy

Every card has a **name**, belongs to one **hero**, and carries one or more **symbols**,
resolved **top to bottom (in the order listed)**.

| Symbol | Name         | Effect |
|--------|--------------|--------|
| ⚔ n    | **Strike n** | Deal *n* damage to **one opponent** of your choice (see §7). |
| 🛡 n   | **Guard n**  | After this card resolves, it stays in front of you as a guard with *n* durability (see §8). |
| ✚ n    | **Mend n**   | Heal *n* HP, up to the maximum of 10. |
| 📜 n   | **Draw n**   | Draw *n* cards. |
| ⚡     | **Surge**    | You may play **one additional card** this turn. |
| ★      | **Power**    | A hero-specific effect, written on the card. |

## 5. Turn structure

- **R-5.1 Start of turn:** the active player draws **1** card. Their plays remaining is set to **1**.
- **R-5.2 Play step:** while plays remaining > 0, the active player **must** play one card
  from their hand. Playing a card reduces plays remaining by 1, then the card's symbols
  resolve in order. Each ⚡ Surge adds 1 to plays remaining.
- **R-5.3** Passing is not allowed: a card must be played if one is in hand and a play remains.
  The R-6.1 refill guarantees the active player always has a card while a play remains.
- **R-5.4 End of turn:** when plays remaining reaches 0 (after the card resolves), the turn
  passes to the next non-knocked-out player in seat order.
- **R-5.5** A card whose choices cannot be made (e.g. *Melt Armor* with no guards in play,
  *Raise the Fallen* with an empty discard pile) may still be played; the impossible parts
  simply do nothing.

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
- **R-7.3** "HP damage" means damage that actually reduced HP (after guards). Some powers
  care about this (e.g. *Life Leech*).
- **R-7.4** Effects that "destroy a guard" remove it regardless of durability.
- **R-7.5** Heroes never damage themselves; Strike always targets an opponent.

## 8. Guards

- **R-8.1** A card with a 🛡 symbol stays in its owner's guards zone after resolving, with
  durability equal to its Guard value. Its other symbols still resolve normally.
- **R-8.2** Damage to a guard persists between turns. Guards do not heal unless a card says so
  (e.g. *Reforge*).
- **R-8.3** A player may have any number of guards.

## 9. Knockouts and winning

- **R-9.1** A hero at **0 HP** is immediately **knocked out**. Their hand, draw pile, discard
  pile and guards leave the game. They take no more turns and cannot be targeted.
- **R-9.2** If the active player knocks out every remaining opponent, they win immediately,
  even with plays remaining.
- **R-9.3** If a player **leaves** the match, or stays **disconnected** past the forfeit
  timeout (MVP: 90 seconds, configurable), they are knocked out (forfeit).
- **R-9.4** When one hero remains, the match ends and that player wins. Because heroes never
  damage themselves, the active player always survives their own turn, so there is
  always exactly one winner.

## 10. Choices and targeting

All choices are made by the player who played the card and are sent with the play
action, so a card resolves in one step:

| Choice                       | Used by |
|------------------------------|---------|
| Target opponent (per Strike) | Strike, Life Leech, Shield Slam, Disarm |
| Target per hit               | Flurry (3 separate hits, may differ) |
| Target guard (any player's)  | Melt Armor |
| Cards in own hand            | Kindling |
| Card in own discard pile     | Raise the Fallen |

- **R-10.1** If a card has several Strike symbols, they all hit the same chosen opponent.
- **R-10.2** If a choice is invalid (knocked-out target, card not in hand, etc.) the server
  rejects the action and nothing changes.

## 11. Hidden information

- **R-11.1** Public: every hero's HP, guards and their durability, discard piles, hand
  **sizes**, draw pile **sizes**, whose turn it is, plays remaining, and every resolved card.
- **R-11.2** Private: the cards in a player's hand (visible only to that player).
- **R-11.3** Hidden from everyone: draw pile order and random results until revealed.
  Cards discarded at random by an opponent's power are revealed when discarded.

## 12. Hero powers summary

Full card text lives in [`CARD_CATALOG.md`](CARD_CATALOG.md).

| Hero | Style | Powers |
|------|-------|--------|
| **Brakka Ironhide**, the Iron Warden | Guards and endurance | Shield Slam, Reforge |
| **Sella Cinderveil**, the Ember Witch | Area damage, guard breaking | Firestorm, Melt Armor, Kindling |
| **Mortis Vane**, the Gravecaller | Drain, recursion, discard pressure | Life Leech, Raise the Fallen, Grave Pact |
| **Ryn Quickwind**, the Gale Duelist | Tempo and chained plays | Flurry, Disarm, Tailwind |

## 13. Edge cases (decided)

- **E1** Strike on an opponent whose guards absorb all damage: no HP is lost; Life Leech heals 0.
- **E2** Firestorm hits each opponent separately, each through their own guards.
- **E3** Melt Armor may target your own guard (rarely useful, but legal).
- **E4** Raise the Fallen cannot take another *Raise the Fallen*.
- **E5** Kindling with 0 cards chosen still draws 1.
- **E6** Grave Pact / Disarm on a player with an empty hand does nothing to them; the R-6.1
  refill then applies to anyone left with an empty hand.
- **E7** Mend at full HP does nothing (no overheal).
- **E8** Shield Slam's damage uses guard durability **at the moment it resolves**; it is capped at 4.
- **E9** A player knocked out mid-resolution is skipped by any remaining effects of that card.

## 14. Glossary

- **Active player** — the player whose turn it is.
- **Opponent** — any other hero not knocked out.
- **Guard** — a card in the guards zone with durability.
- **Plays remaining** — how many more cards the active player must play this turn.
