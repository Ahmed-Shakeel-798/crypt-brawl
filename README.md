# Crypt Brawl

[![CI](https://github.com/Ahmed-Shakeel-798/crypt-brawl/actions/workflows/ci.yml/badge.svg)](https://github.com/Ahmed-Shakeel-798/crypt-brawl/actions/workflows/ci.yml)

**A real-time, 2–4 player free-for-all card game for the browser. Pick a hero, raise your guards, and be the last one standing.**

### ▶ [Play it now](https://crypt-brawl-daln.onrender.com) · 📖 [Read the rule book](docs/GAME_RULES.md) · 🃏 [See every card](docs/CARD_CATALOG.md)

<sub>Free hosting: if nobody has played for a while, the first visit takes about a minute to wake the server.</sub>

<p align="center">
  <img src="docs/screenshots/match-desktop.webp" alt="A four-player match: Ash (Brakka) is about to play Crushing Swing at Vera, whose Smoke Veil guard is up; Ash's Hold the Line is the last card played" width="900">
</p>

## What it is

Crypt Brawl is an original card game I designed and built from scratch: the rules, the
four heroes, all 120 cards and the web app. No installs and no accounts. Open the link,
pick a name, create a room and send the code (or the invite link) to up to three friends.

Everyone picks a hero, each with its own 30-card deck and play style. On your turn you
draw a card and play one: strike an opponent, raise a guard that soaks up damage, heal,
draw more, or chain extra plays. Heroes at 0 HP are knocked out, and **the last hero
standing wins**. It plays just as well on a phone as on a desktop.

Under the hood it's a full multiplayer system:

- **Centralized game server.** Every move is checked by a pure, deterministic rules
  engine on the server, and each player is only sent what they're allowed to see, so a
  modified browser can't cheat.
- **Event-sourced match log.** Every match is written to PostgreSQL as an append-only
  log of moves while it's played. Matches survive server restarts, players can refresh
  or lose signal and drop straight back in, and any match can be replayed move by move.
- **Tested end to end.** 300+ unit and integration tests, a simulator that balances the
  heroes over 60,000 matches, and browser tests that play real matches on desktop and
  phone screens on every push.
- **Polish.** Custom card frames, press and hold to read any card, and sound effects
  synthesised in the browser.

## The heroes

Each hero plays differently. Four cards from each deck:

**Brakka Ironhide, the Iron Warden**: guards and endurance

<p align="center"><img src="docs/screenshots/cards-brakka.webp" alt="Brakka's cards: Shield Slam, Reforge, Iron Wall, Rally Cry" width="820"></p>

**Sella Cinderveil, the Ember Witch**: area damage and guard breaking

<p align="center"><img src="docs/screenshots/cards-sella.webp" alt="Sella's cards: Firestorm, Melt Armor, Kindling, Scorch" width="820"></p>

**Mortis Vane, the Gravecaller**: drain, recursion and discard pressure

<p align="center"><img src="docs/screenshots/cards-mortis.webp" alt="Mortis's cards: Life Leech, Raise the Fallen, Grave Pact, Death's Grip" width="820"></p>

**Ryn Quickwind, the Gale Duelist**: tempo and chained plays

<p align="center"><img src="docs/screenshots/cards-ryn.webp" alt="Ryn's cards: Flurry, Disarm, Tailwind, Quick Cut" width="820"></p>

The full card list is in the [card catalog](docs/CARD_CATALOG.md), or in the game at
[`/?cards`](https://crypt-brawl-daln.onrender.com/?cards).

## On a phone

<p align="center">
  <img src="docs/screenshots/match-phone.webp" alt="A two-player match on a phone: it's Nell's turn, with Mortis's cards in hand" width="300">
  &nbsp;&nbsp;
  <img src="docs/screenshots/card-zoom-phone.webp" alt="Life Leech shown full size after pressing and holding it" width="300">
</p>
<p align="center"><sub>Tap a card to play it, and press and hold any card to read it full size.</sub></p>

## Artwork

The hero artwork was generated with **ChatGPT's image generation (OpenAI)** from prompts
written for this project (see [`docs/ART.md`](docs/ART.md)). The card frames, symbols and
layout are built in HTML and CSS. All heroes, cards and names are original to this game.

## Running it locally

Requires Node 22 and pnpm 10 (`corepack enable` installs the right pnpm).

```bash
git clone https://github.com/Ahmed-Shakeel-798/crypt-brawl.git
cd crypt-brawl
pnpm install
pnpm dev
```

Then open http://localhost:5173 in two browser windows (or one normal and one private
window) and play against yourself. The game server runs on port 3001.

Or run everything, PostgreSQL included, with Docker: `docker compose up`, then open
http://localhost:5173.

Without a database the game works the same. Set `DATABASE_URL` (see
`apps/server/.env.example`) to keep match history and survive restarts.

| Command                                             | What it does                                                         |
| --------------------------------------------------- | -------------------------------------------------------------------- |
| `pnpm check`                                        | Lint, format check, type check, all tests, production build          |
| `pnpm e2e`                                          | Browser tests: builds the app and plays full matches in Chromium     |
| `pnpm --filter @crypt-brawl/simulator report`       | Balance report from 60,000 simulated matches (add `--bot heuristic`) |
| `pnpm --filter @crypt-brawl/simulator bots`         | Heuristic bot against random bot, head to head                       |
| `pnpm --filter @crypt-brawl/server replay --latest` | Replay the latest recorded match (needs `DATABASE_URL`)              |

## Built with

TypeScript throughout · React, Vite and Tailwind CSS · Node.js with Fastify and
Socket.IO · PostgreSQL (Neon) · Zod · Vitest and Playwright · Docker · GitHub Actions ·
hosted on Render

## Learn more

- [How it works](docs/ARCHITECTURE.md): the architecture, and what happens from joining a room to the last hit
- [Rule book](docs/GAME_RULES.md) and [card catalog](docs/CARD_CATALOG.md)
- [Match log and replays](docs/MATCH_LOG.md) · [client/server protocol](docs/PROTOCOL.md)
- [The heuristic bot](docs/HEURISTIC_BOT.md): how the computer player thinks
- [Balance report](docs/BALANCE.md): how balanced the heroes are, measured with both bots
- [Deploying on Render and Neon](docs/DEPLOY.md) · [card art and prompts](docs/ART.md)
- [Plan, decisions and progress](TODO.md)
