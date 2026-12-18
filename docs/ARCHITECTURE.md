# Crypt Brawl — How It Works

A high-level tour: what runs where, and what happens from the moment a player opens the
game to the end of a match.

## At a glance

- **One service, one address.** A Node.js game server (Fastify + Socket.IO) serves the
  web app and runs every match. It's deployed as a Docker container on Render, with
  PostgreSQL on Neon.
- **The browser only asks.** The React app sends requests ("play this card at Ben") over
  a WebSocket. The server checks each one, applies it, and sends every player their own
  view of the game: your hand, but only the _number_ of cards in other hands.
- **The rules are a pure function.** `applyAction(state, action, cards) → (new state, events)`:
  no network, no database, no clock. Shuffles come from a seeded random number generator,
  so the same seed and the same moves always produce the same match.
- **Joining is guest-based.** Enter a name, get a secret reconnect token kept in the
  browser. Create a room and share its 5-letter code; everyone picks a hero and readies
  up; the host starts.
- **Matches are event-sourced.** Each accepted move is queued and appended to PostgreSQL
  in the background, so the game never waits on the database. After a restart the server
  rebuilds live matches by replaying their moves, and finished matches can be replayed
  move by move.
- **Disconnects are handled.** A player who drops has 60 seconds to come back (refresh,
  new tab or lost signal) before they forfeit.

| Layer        | Technology                                                                |
| ------------ | ------------------------------------------------------------------------- |
| Web app      | React, Vite, Tailwind CSS, Zustand, Socket.IO client, Web Audio           |
| Game server  | Node.js, Fastify, Socket.IO, Zod (validates every message)                |
| Rules engine | Pure TypeScript, seeded RNG (xoshiro128\*\*)                              |
| Storage      | PostgreSQL via `pg`, plain SQL migrations                                 |
| Tests        | Vitest, PGlite and real PostgreSQL, Playwright, balance simulator         |
| Delivery     | Docker (multi-stage), GitHub Actions CI, Render (auto-deploy on green CI) |

## The big picture

```mermaid
flowchart LR
  subgraph Browser["Player's browser"]
    UI["Web app (React)<br/>screens, cards, animations"]
  end
  subgraph Server["Game server (Node.js)"]
    GW["Gateway<br/>checks every message"]
    RM["Room manager<br/>rooms, lobby, timers"]
    EN["Rules engine<br/>(pure game logic)"]
    Q["Write queue"]
  end
  DB[("PostgreSQL<br/>match log + sessions")]

  UI -- "commands (WebSocket)" --> GW
  GW -- "your view + events" --> UI
  GW --> RM --> EN
  RM --> Q --> DB
```

Three parts, three jobs:

| Part                            | Job                                                                     | Trusted?         |
| ------------------------------- | ----------------------------------------------------------------------- | ---------------- |
| **Web app** (`apps/web`)        | Shows the game and sends what the player wants to do                    | No: it only asks |
| **Game server** (`apps/server`) | Holds the real game, checks every request, tells everyone what happened | Yes: it decides  |
| **Database** (PostgreSQL)       | Remembers sessions and every match, move by move                        | Storage only     |

The key idea is the **authoritative server**: the browser never decides anything that
matters (damage, whose turn it is, what cards you hold). It sends a request such as "play
this card at Ben"; the server checks it against the rules and either applies it or refuses.
A modified browser can't cheat, because the browser has no say.

## The code, as building blocks

```
packages/engine      The rules: pure TypeScript, no network, no database, no screen.
packages/game-data   The 4 heroes and 120 cards, as data.
packages/shared      The message formats both sides agree on (names, shapes, checks).
apps/server          The game server: sessions, rooms, the engine, the match log.
apps/web             The web app: screens and interaction.
```

Both the server and the web app include `engine`, `game-data` and `shared`. The web app
uses them only to _display_ things (card names, what a card needs you to choose) — the
real rules always run on the server.

## A player's journey, step by step

### 1. Opening the game: where the code comes from

The player opens the game's address. The server sends back a small HTML page and the
web app: one JavaScript file (about 390 KB, roughly 115 KB compressed) plus styles. The
browser runs it; from then on everything happens inside that page.

_(In development, Vite serves the web app on port 5173 and the game server runs on 3001.
In production the game server serves the built web app itself: one address, one
service.)_

### 2. Connecting

The web app opens a **WebSocket** to the server (via Socket.IO, which also reconnects
automatically after a network drop). Unlike normal web requests, this connection stays
open, so the server can push updates the moment something happens. The server's first
message says which protocol version it speaks; an outdated page is told to refresh.

### 3. Who are you? (guest sessions)

- **New player:** enters a name → the server creates a guest identity (a random ID) and a
  secret **reconnect token**. The browser keeps the token in local storage; the server
  keeps only a hash of it (in memory and in the database).
- **Returning player** (refresh, new tab, network drop, server restart): the page sends
  the saved token → the server finds the identity and puts them back where they were.

### 4. Rooms and the lobby

One player creates a room and gets a 5-letter code (and a link to share). Others join
with the code. In the lobby everyone picks a different hero and readies up; the host
presses Start. Every change is announced to everyone in the room.

### 5. The match starts

The server picks a **secret random seed** and asks the rules engine to set up the match:
shuffle each deck, deal 3 cards each, choose who goes first. The match is written to the
database. Then each player is sent **their own view** of the game: everyone's HP, guards
and discard piles, but only _their own_ hand — other hands appear only as counts.

### 6. A turn: what happens when you play a card

```mermaid
sequenceDiagram
  participant A as Ana's browser
  participant S as Game server
  participant E as Rules engine
  participant D as Database
  participant B as Ben's browser

  A->>S: game:play { card, target: Ben }
  S->>S: rate limit · check message shape · who is this?
  S->>E: applyAction(current state, action)
  E-->>S: new state + list of events (or "not allowed")
  S-)D: queue action + events (written in the background)
  S-->>A: events + Ana's view
  S-->>B: events + Ben's view
  S-->>A: ok (reply to the command)
  A->>A: animate (−2, shake), show new state
  B->>B: animate, show new state
```

1. Ana taps a card, taps Ben as the target, presses **Play**.
2. The browser sends one small message: which card, which choices.
3. The server checks it isn't spam (rate limit), that the message is well-formed, and
   who sent it.
4. The **rules engine** checks the move against the rules (is it Ana's turn? is the card
   in her hand? is Ben a valid target?) and, if it's legal, resolves it.
5. The engine returns the new game state and a list of **events** ("Ana played
   Firebolt", "Ben took 2 damage", "Ben's turn").
6. The server queues the action and its events for the database — players don't wait for
   this — and sends every player the events plus their own updated view. Ana's command is
   then acknowledged.
7. Each browser plays animations from the events and redraws from the view.

If the move is illegal, only Ana gets a refusal with a reason ("It is not your turn") and
nothing changes.

### 7. When someone disconnects

The other players see "Reconnecting…". The player has 60 seconds to come back (the page
reconnects by itself, or they reopen the tab); after that they forfeit. If the server
itself restarts, it rebuilds matches in progress from the database and waits for players
to return.

### 8. The end

When one hero is left, the engine announces the winner; the result is saved. The host can
take everyone back to the lobby for a rematch.

## The rules engine, in a little more detail

The engine is the heart of the game and is deliberately simple to reason about:

**One function does everything:** `applyAction(state, action) → new state + events`.
It never changes the old state, never talks to the network or the database, and never
reads the clock. Given the same state and the same action, it always gives the same answer.

**Randomness is reproducible.** Shuffles and random discards use a random number
generator that starts from the match's seed and is stored inside the game state. Same seed

- same actions = the same match, every time. That's what makes replays and crash recovery
  possible (see [`MATCH_LOG.md`](MATCH_LOG.md)).

**Cards are data, not code.** A card is a list of effects, e.g. Firebolt is
`[STRIKE 2]`, Spark is `[STRIKE 1, SURGE]`. The engine has one small handler per effect
type (strike, guard, heal, draw, surge, plus the hero powers) and runs a card's effects
in order. Rebalancing a card means editing a number in `game-data`, not engine code.

**Hidden information is cut out on the way out.** The server keeps the full state (every
hand, every draw pile, the seed). Before anything is sent, `viewFor(state, player)` builds
that player's view and leaves out everything they shouldn't see. Tests check this after
every play.

**Where the rules are written down:** [`GAME_RULES.md`](GAME_RULES.md) (numbered rules,
worked examples) and [`CARD_CATALOG.md`](CARD_CATALOG.md) (every card). Tests are tied to
the rule numbers.

## How we know it works

| Check            | What it covers                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------- |
| Engine tests     | Every numbered rule, every edge case, every example in the rules                            |
| Simulator        | Thousands of random matches; checks no card is ever lost, HP stays 0–10, exactly one winner |
| Recorded matches | Saved matches must replay to exactly the same events                                        |
| Server tests     | Real connections: full matches, reconnecting, cheating attempts, simultaneous moves         |
| Browser tests    | Real browsers (one phone-sized) playing full matches through the actual screens             |

All of these run on every push to GitHub.

## Glossary

- **WebSocket** — a connection that stays open so the server can push updates instantly.
- **Session / reconnect token** — your guest identity, and the secret that proves it.
- **Room code** — the 5 letters friends use to join the same lobby.
- **State** — everything about the match at one moment.
- **Action** — one thing a player does (play a card, forfeit).
- **Event** — one thing that happened as a result (damage dealt, turn started).
- **View** — the part of the state one player is allowed to see.
- **Seed** — the secret number all of a match's randomness comes from.
- **Event log** — the match recorded as setup + every action and event, in order.
