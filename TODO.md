# TODO — Crypt Brawl

Living plan for the project: scope, decisions, and what is done vs. left.
Update this file in the same commit as the work it describes.

Status legend: `[x]` done · `[ ]` not started · `[~]` in progress

---

## Scope (MVP)

- Web only (desktop and mobile-sized browsers). No native mobile app.
- 2–4 players per match, joined by room code.
- Guest players only (display name, no accounts).
- Human players only (no bots in the game; a random-move bot exists only for tests).
- Original game: own title, heroes, cards, text and artwork. Gameplay follows the
  quick free-for-all style agreed in planning (HP, guards, strikes, heals, draws,
  surges, hero powers, last hero standing).

Out of scope for MVP: mobile app, AI opponents, accounts/profiles, matchmaking,
tournaments, chat, spectators.

---

## Decisions

| #   | Decision                 | Choice                                                                                                                                                                                                                                           | Why                                                                                                                                        |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Language                 | TypeScript everywhere                                                                                                                                                                                                                            | Shared types between engine, server and web                                                                                                |
| D2  | Repo layout              | pnpm workspaces monorepo                                                                                                                                                                                                                         | One repo, shared packages, independent apps                                                                                                |
| D3  | Rules engine             | Pure TypeScript package, no I/O                                                                                                                                                                                                                  | Testable in isolation; server and web can both import it                                                                                   |
| D4  | Engine style             | `(state, action) → { state, events }`, deterministic with seeded RNG                                                                                                                                                                             | Replayable, easy to test, no hidden mutation                                                                                               |
| D5  | Card definitions         | Data in `packages/game-data`, interpreted by effect handlers                                                                                                                                                                                     | Tune cards without touching engine code                                                                                                    |
| D6  | Authority                | Server holds the only real game state; clients send intents                                                                                                                                                                                      | Prevents cheating                                                                                                                          |
| D7  | Server framework         | Plain Node + Socket.IO (Fastify for HTTP health/config)                                                                                                                                                                                          | Server is small; NestJS would add boilerplate without benefit. Revisit if it grows                                                         |
| D8  | Realtime                 | Socket.IO with acknowledgements on every command                                                                                                                                                                                                 | Built-in reconnect, rooms, ack/error per command                                                                                           |
| D9  | Validation               | Zod schemas for every client → server message                                                                                                                                                                                                    | Reject malformed input at the edge                                                                                                         |
| D10 | Concurrency              | Each command is handled synchronously, start to finish, on Node's single thread, so commands on a room can't interleave                                                                                                                          | No queue needed while nothing is async; add a per-room queue when persistence (Phase 5) makes handlers async                               |
| D11 | Hidden info              | Per-player state projection (`viewFor(state, playerId)`)                                                                                                                                                                                         | Hands and deck order never leave the server                                                                                                |
| D12 | Identity                 | Guest UUID + high-entropy reconnect token (hashed server-side), stored in localStorage                                                                                                                                                           | Survives socket reconnects and page reloads                                                                                                |
| D13 | Live state               | In memory, single server instance                                                                                                                                                                                                                | Enough for 4-player rooms; no Redis for MVP                                                                                                |
| D14 | Persistence              | PostgreSQL via `pg` with plain SQL and in-code migrations (changed from Prisma in Phase 5); optional `DATABASE_URL`                                                                                                                              | Three tables don't need an ORM; Prisma downloads a native engine from a host this build environment blocks and adds a code-generation step |
| D15 | Web app                  | React + Vite + Tailwind + Zustand                                                                                                                                                                                                                | Simple, fast; no game engine needed                                                                                                        |
| D16 | Testing                  | Vitest (unit), random-play simulation, Playwright (multi-browser E2E)                                                                                                                                                                            | Rules bugs found by simulation, not by players                                                                                             |
| D17 | Delivery                 | Docker + GitHub Actions                                                                                                                                                                                                                          | Reproducible builds and CI                                                                                                                 |
| D18 | Forfeit                  | Disconnected > 60 s (configurable) or leaving = knocked out                                                                                                                                                                                      | A missing player cannot stall the match                                                                                                    |
| D19 | Choices                  | All card choices (targets, discards, recovered card) sent with the play action                                                                                                                                                                   | Each card resolves in one step; no pending-prompt state in MVP                                                                             |
| D20 | Git                      | Work on `main` for now; repo is `Ahmed-Shakeel-798/crypt-brawl`                                                                                                                                                                                  | Requested by the project owner                                                                                                             |
| D21 | Title                    | **Crypt Brawl**                                                                                                                                                                                                                                  | Confirmed by the project owner                                                                                                             |
| D22 | Damage through guards    | Carries over: oldest guard first, then next guard, then HP                                                                                                                                                                                       | Confirmed by the project owner                                                                                                             |
| D23 | TypeScript version       | TypeScript 6.x (not 7)                                                                                                                                                                                                                           | typescript-eslint does not support TS 7 yet; revisit when it does                                                                          |
| D24 | Internal packages        | `engine`, `game-data`, `shared` export TypeScript source; no separate build                                                                                                                                                                      | Vite and tsx read TS directly; the server build (tsup) bundles them                                                                        |
| D25 | Dev connection           | Web dev server proxies `/socket.io` and `/health` to the game server                                                                                                                                                                             | Browser talks to one origin in dev and prod; no CORS surprises                                                                             |
| D26 | Package boundaries       | `engine` has no deps; `game-data` → `engine`; `shared` → `zod`; server and web use all three                                                                                                                                                     | Keeps the rules engine free of I/O and UI                                                                                                  |
| D27 | Engine API               | `createGame(setup, catalog)` and `applyAction(state, action, catalog)` return a new state plus public events; the input state is never modified                                                                                                  | Pure and replayable; the server just stores the latest state                                                                               |
| D28 | Random numbers           | xoshiro128\*\* seeded from a secret string (cyrb128 hash); the generator state lives in `GameState`                                                                                                                                              | Same seed + same actions = same match; the seed never leaves the server                                                                    |
| D29 | Card choices             | Every choice travels with the play action and is validated up front; unused choices are rejected; Melt Armor and Raise the Fallen choices are optional (R-10.3)                                                                                  | One-step resolution, no pending prompts                                                                                                    |
| D30 | Simulator                | Separate `packages/simulator` (random bot, invariant checks, balance report, §14 scenario tests)                                                                                                                                                 | Keeps the engine free of real card data; the bot is test-only                                                                              |
| D31 | Balance                  | Card set v2, tuned until simulated win rates sit near the expected rate (log in `CARD_CATALOG.md`)                                                                                                                                               | v1 had 96–99% Ryn wins and 98–2 matchups                                                                                                   |
| D32 | Room logic               | `RoomManager` holds rooms, lobbies and matches with no Socket.IO code; a thin gateway maps commands and broadcasts                                                                                                                               | Room rules are unit-tested with fake timers; sockets are tested end to end                                                                 |
| D33 | Sessions                 | Guest UUID + 256-bit reconnect token; only the SHA-256 of the token is stored; one identity may have several tabs                                                                                                                                | Survives reloads and reconnects; a leaked session table can't be used to log in                                                            |
| D34 | Room codes               | 5 characters from an alphabet without look-alikes (no 0/O, 1/I/L), case-insensitive                                                                                                                                                              | Easy to read out loud; ~28 million codes                                                                                                   |
| D35 | Lobby disconnects        | A disconnected player keeps their lobby seat for 60 s (configurable), then is removed                                                                                                                                                            | Same grace period as in a match                                                                                                            |
| D36 | Leaving a match          | Leaving is an immediate forfeit; the seat stays (marked `left`) to show the result; the host can return a finished room to the lobby for a rematch                                                                                               | Results stay visible; rematches keep the group together                                                                                    |
| D37 | Event order              | `GAME_FINISHED` is always the single last event of the final action                                                                                                                                                                              | Found by the socket tests: Life Leech healed after the win was announced                                                                   |
| D38 | Web state                | One Zustand store owns the connection, session, room, game view, log and the card being played; screens follow the store                                                                                                                         | One source of truth; easy to test against a fake socket                                                                                    |
| D39 | Playing a card           | Tap a card, make its choices on the table (tap opponents, guards, hand cards, discard pile), then press Play                                                                                                                                     | No accidental plays; works the same with mouse and touch                                                                                   |
| D40 | Invite links             | The address bar always shows `?room=CODE`; opening such a link asks for a name and joins                                                                                                                                                         | Sharing a link is the easiest way to get friends in                                                                                        |
| D41 | Room state on join       | The server sends the room straight to a player who joins or creates it (the room broadcast goes out before they join its channel)                                                                                                                | Found in the first browser run: the creator never saw their lobby                                                                          |
| D42 | What is stored           | Every match as an event log, written as it is played: setup with the seed, every action with its events, then the result (see `docs/MATCH_LOG.md`)                                                                                               | Replays any match exactly; rebuilds matches after a restart                                                                                |
| D43 | Saving                   | Per-match in-memory write queue: one write in flight, whatever queued meanwhile goes in the next transaction, retries 1 s → 30 s, idempotent writes; flushed on normal shutdown                                                                  | Players never wait for the database; a crash loses at most the unwritten tail (normally 0–1 actions)                                       |
| D44 | Database tests           | In-process PGlite always; a real PostgreSQL too when `TEST_DATABASE_URL` is set (CI)                                                                                                                                                             | Tests run anywhere without setup, and CI proves the real driver                                                                            |
| D45 | Browser tests            | `e2e/` with Playwright against the production builds (bundled server + `vite preview`), in CI with match recording on                                                                                                                            | Tests what we deploy, end to end                                                                                                           |
| D46 | Event log, not Kafka     | The log lives in PostgreSQL                                                                                                                                                                                                                      | A match writes a few small rows a minute; Kafka is for far higher volumes and many consumers                                               |
| D47 | Recovery                 | At startup, sessions and `playing` matches are loaded and replayed; forfeit clocks start only when the first player returns; unreturned matches become `abandoned`                                                                               | Restarts and host sleeps don't end matches                                                                                                 |
| D48 | Sessions in the database | `guest_sessions` stores the token hash, name and last seen (written at most every 10 minutes per player)                                                                                                                                         | Players can reclaim seats in restored matches                                                                                              |
| D49 | Rules version            | `RULES_VERSION` = engine version + card set version, stored per match; other-rules matches are not restored                                                                                                                                      | Old matches only replay exactly under their own rules                                                                                      |
| D50 | Golden replays           | Recorded matches in `packages/simulator/fixtures/matches` must replay to identical events on every test run                                                                                                                                      | Catches any engine change that alters games                                                                                                |
| D51 | Hosting                  | Render (free web service) + Neon (free PostgreSQL)                                                                                                                                                                                               | No credit card; Render's own free database is deleted after 30 days, Neon's isn't                                                          |
| D52 | One service              | The game server also serves the built web app (`WEB_DIST`); hashed assets cached for a year, `index.html` never cached                                                                                                                           | One address, no CORS, one thing to deploy                                                                                                  |
| D53 | Docker                   | Multi-stage image with only the server's production dependencies, running as a non-root user; CI builds it and checks health, web app, Socket.IO and clean shutdown                                                                              | Same image everywhere; works on Render and any other Docker host                                                                           |
| D54 | Card art                 | No image per card: one full-card painting per hero with name, symbols, rules text and game name drawn on top; SVG emblem layout for heroes without one; avatars cropped from the painting                                                        | Four images cover 120 cards; text is always crisp and correct; art can be swapped without code changes                                     |
| D55 | Card layout              | Classic frame: name plate, art window (about half the card), type line, text box with symbol badges top-right and plain-English rules at one fixed size; compact layout up to 150 px wide                                                        | Long power text fits without shrinking; symbols never crowd the text; readable in a hand on a phone                                        |
| D56 | Reading cards            | Press and hold (or right-click) any card, or tap the last played card or a gallery card, to zoom; the play bar shows the selected card's rules                                                                                                   | Small cards show only symbols; full text is always one gesture away                                                                        |
| D57 | Sound effects            | Synthesised in the browser with Web Audio from game events; no audio files; mute button remembered per device                                                                                                                                    | Nothing to download or license; every sound is tunable in code; preview at `/?sounds`                                                      |
| D58 | Smarter bots             | A heuristic bot (search over its own turn + hand-written evaluation function), kept separate from the random bot; plays fair via determinization                                                                                                 | Random bots misjudge cards that need timing, so balance needs a bot that plays sensibly; see `docs/HEURISTIC_BOT.md`                       |
| D59 | Balance v3               | Cards changed for Ryn (Cloak of Winds gains ⚡), Mortis (Life Leech heals 1, Rotting Ward 🛡 2, more Bone Wall and Grave Pact, fewer Bone Spike) and Brakka (Crushing Swing 2 → 4, Hammer Blow 6 → 4); 2-player first player skips the first draw | Tuned with the heuristic bot over ~30 tested combinations; see `docs/BALANCE.md`                                                           |

---

## Phase 0 — Game specification `[x]`

Deliverables: [`docs/GAME_RULES.md`](docs/GAME_RULES.md), [`docs/CARD_CATALOG.md`](docs/CARD_CATALOG.md).

- [x] Original title (working): **Crypt Brawl**
- [x] Setup, turn structure, drawing, reshuffle, empty-hand refill
- [x] Damage and guard rules (oldest guard first, damage carries over)
- [x] Knockout, forfeit and win conditions
- [x] Hidden vs public information
- [x] Four original heroes, 30 cards each, with card IDs
- [x] Effect primitives derived from the card list
- [x] Edge cases E1–E9 decided
- [x] Worked examples (`GAME_RULES.md` §14, 10 scenarios) to seed engine tests
- [~] Owner review of rules and cards (title, guards and forfeit confirmed)

### Open questions for review

- [x] Final game title → **Crypt Brawl** (D21)
- [x] Damage carries over through guards (D22)
- [x] Forfeit timeout → **60 s** (D18)
- [x] Hero names / themes → confirmed
- [ ] Add a card that bypasses guards? (none in the current set)
- [x] First-player advantage: in 2-player matches the first player now skips their first draw
      (R-5.1, D59). Giving the second player an extra card instead was tested and upset hero balance.

## Phase 1 — Project foundation `[x]`

- [x] pnpm workspace, root `package.json`, `pnpm-workspace.yaml`, `.nvmrc` (Node 22 LTS)
- [x] `tsconfig` base + per-package configs, ESLint, Prettier, `.editorconfig`
- [x] `packages/engine` (rule constants, hero IDs), `packages/game-data` (hero roster), `packages/shared` (protocol version, event names, Zod schemas)
- [x] `apps/server` (Fastify + Socket.IO): `/health`, `server:hello` on connect, env config with Zod, graceful shutdown
- [x] `apps/web` (Vite + React + Tailwind): title, live server status over Socket.IO, hero roster
- [x] Vitest in every package (16 tests); root `pnpm lint | typecheck | test | build | check`
- [x] GitHub Actions: install, lint, format check, typecheck, test, build on push to `main` and on PRs
- [~] `docker-compose.yml` for local dev (server + web; Postgres added in Phase 5) — config validated, not yet run (no Docker daemon in the build environment)

Deliverable: `pnpm dev` runs web and server; CI is green.

## Phase 2 — Rules engine `[x]`

- [x] Card data in `game-data` matching `CARD_CATALOG.md` (test: 30 cards per hero, IDs unique)
- [x] `GameState`, `PlayerState`, `CardInstance`, `GameAction`, `GameEvent` types
- [x] Seeded RNG; shuffling and random discards go through it
- [x] Setup (R-3.x): decks, opening hands, random first player
- [x] Turn flow (R-5.x): start-of-turn draw, plays remaining, forced play, turn passing
- [x] Drawing (R-6.x): reshuffle, empty-hand refill, lost draws
- [x] Damage and guards (R-7.x, R-8.x)
- [x] Effect handlers for every primitive in the catalog
- [x] Action validation (R-10.x) with clear error codes
- [x] Knockouts, forfeit action, winner (R-9.x)
- [x] `viewFor(state, playerId)` projection (R-11.x)
- [x] Unit tests per rule ID, per edge case E1–E9 and per §14 scenario
- [x] Random-play simulation: thousands of seeded matches, 2/3/4 players; asserts invariants
      (HP 0–10, card counts conserved, exactly one winner, no stuck turns)
- [x] Balance report from simulation (win rate per hero and per seat) → tuned catalog to v2
- [x] Test that `CARD_CATALOG.md` and the card data never drift apart

Result: 144 tests (engine 58, game-data 50, simulator 25, shared 3, server 4, web 4), including
1,200 random matches checked after every action. Engine coverage of the rules is complete;
real-player balance still needs playtests (Phase 4+).

Deliverable: complete matches play out in tests with no UI or network.

## Phase 3 — Multiplayer server `[x]`

- [x] Guest session: create/resume with reconnect token (D33)
- [x] Rooms: create (short random code), join, leave, host transfer when host leaves (D34)
- [x] Lobby: hero pick (unique), ready toggle, host starts when 2–4 players are ready
- [x] Commands applied atomically (D10); engine call; broadcast per-player views + events
- [x] Zod validation and ack/error on every command; per-connection rate limiting
- [x] Disconnect / reconnect; forfeit timer (D18); lobby timeout (D35); multiple tabs
- [x] Room cleanup when empty or idle; session cleanup after 24 h
- [x] Integration tests with 4 simulated Socket.IO clients playing a full match
- [x] Rematch: host returns a finished room to the lobby (D36)
- [x] Protocol reference: [`docs/PROTOCOL.md`](docs/PROTOCOL.md)

Result: server 38 tests (rooms 18, sockets 12, sessions 4, app 4), the socket tests passing
40 runs in a row. The socket tests found one engine bug, fixed with a regression test (D37).

Deliverable: four scripted clients complete a match over the network.

## Phase 4 — Web app `[x]`

- [x] Landing: display name, create room, join by code; invite links (`?room=CODE`) join automatically (D40)
- [x] Lobby: player list, hero picker, ready, start (host), copy invite link
- [x] Game table: opponents around the top, own hero and hand at the bottom
- [x] HP, guards with durability, discard pile, deck/hand counts, turn and plays remaining
- [x] Play flow: select card → pick required targets/choices → confirm (D39)
- [x] Event-driven animations (floating numbers, shake on hit, last card played) and an action log
- [x] Results screen; return to lobby / rematch
- [x] Responsive layout for phone-sized browsers (one screen high; compact log on phones)
- [x] Session restore: refresh or reopen the tab and you are back in your room or match
- [x] Card art: SVG hero emblems, symbol icons and a card frame drawn from card data; card gallery at `/?cards` (D54)
- [x] Hero artwork, full-card, for all four heroes (AI-generated by the owner; see [`docs/ART.md`](docs/ART.md))

Result: web 44 tests (store and screens against a fake server, play choices, log text).
Checked in real browsers with Playwright: 3 players (one on an emulated iPhone 13) played
full matches through the UI, then a rematch; refresh and reopen-tab reconnects; no console
errors. Turning these browser runs into CI tests is Phase 5.

Deliverable: a full match is playable in browsers.

## Card design v2 `[x]`

- [x] Classic card frame with per-hero colours, type line, symbol badges and rules text (D55)
- [x] Plain-English rules for every basic card; power texts rewritten without symbol shorthand
- [x] Tap-to-zoom: press and hold / right-click / tap (D56); rules text in the play bar
- [x] Cinzel and EB Garamond bundled (open licence)
- [x] Browser tests: every card fits at 96, 128, 224 and 360 px; hold, right-click and tap in a live match

## Phase 5 — Hardening and persistence `[x]`

- [x] Playwright E2E: 2, 3 and 4 browsers play a full match (one player on a phone-sized screen), then a rematch
- [x] Playwright E2E: refresh/reopen reconnect, forfeit after disconnect, leaving mid-match, bad names, unknown and full rooms, start rules
- [x] Tests: simultaneous actions (double-submitted card, every card from every player at once, race for the last seat, double Start)
- [x] Tests: invalid actions, reconnect mid-turn, forfeit
- [x] Tests: no hidden information in any payload: after every play, each client's view is checked against the server's hidden cards
- [x] PostgreSQL: `matches`, `match_players`, `match_actions` (D14, D42)
- [x] Record completed matches and their event logs; a test replays a stored match from its seed and gets identical events
- [x] CI: database tests against PostgreSQL 16, browser tests in a separate job with match recording checked

Result: server 52 tests (database tests run twice, on PGlite and PostgreSQL 16), 9 browser
tests. Socket tests passed 60 runs in a row and browser tests 9 complete runs in a row.

Live matches and sessions are now also written to the database: see Phase 5b.

Deliverable: stable multiplayer MVP with match history.

## Phase 5b — Live match log and replays `[x]`

- [x] Write each match as it is played (event log), not only at the end (D42, D43)
- [x] Background write queue with batching, retries and shutdown flush
- [x] Store guest sessions (token hashes only) (D48)
- [x] Rebuild matches in progress after a restart (D47)
- [x] Rules version stored with every match (D49)
- [x] Replay tool: play-by-play, export to file, replay from file, mismatch check
- [x] Recorded matches replayed on every test run (D50)
- [x] Explainer: [`docs/MATCH_LOG.md`](docs/MATCH_LOG.md)

Checked: a match survives a server restart (test, and on the production build with
PostgreSQL 16); the database tests passed 15 runs in a row on PGlite and PostgreSQL; a
deliberate card change made the recorded-match tests fail as intended.

## Phase 6 — Deployment `[x]`

- [x] Hosting chosen: Render free web service + Neon free PostgreSQL, no credit card (D51)
- [x] Game server serves the built web app: one service, one address (D52)
- [x] Production Dockerfile (multi-stage, non-root, health check); built and checked in CI (D53)
- [x] `render.yaml` Blueprint: Docker, free plan, `/health`, deploys only after CI passes
- [x] Neon-ready database connection (TLS, channel binding, paused-database handling)
- [x] Browser tests run against the single-service production setup
- [x] Step-by-step guide: [`docs/DEPLOY.md`](docs/DEPLOY.md)
- [x] Neon (AWS US East 1) and Render (Virginia) set up by the owner; live at https://crypt-brawl-daln.onrender.com
- [x] Live checks: `/health` reports the database ok; a 3-player match (one on a phone screen) and a rematch played through the real UI
- [~] Logging: JSON logs to Render's log viewer; no external monitoring yet

Deliverable: publicly reachable game.

## Sound effects `[x]`

- [x] 15 synthesised sounds driven by game events: card play, hits (louder when it's you), guard clang and shatter, heal, surge, draws, your turn, knockout, win and lose (D57)
- [x] Mute button in the lobby and match header, remembered on the device
- [x] Preview page at `/?sounds`
- [x] Tests: event-to-sound mapping, mute, and a browser match that must make sound unless muted

See `docs/changes/2026-12-18-sound-effects.md`.

## Smarter bots `[ ]`

- [x] Heuristic bot in its own file, with tests; beats the random bot in ~85% of matches (D58)
- [x] Guide to how it works: `docs/HEURISTIC_BOT.md`
- [x] Rerun the balance report with heuristic bots: results in `docs/BALANCE.md`
- [x] Balance v3: card changes tested with the heuristic bot and applied (D59)
- [ ] Playtest v3 with real players
- [ ] Tune the weights automatically through self-play
- [ ] Monte Carlo lookahead bot

## Later (post-MVP)

- Accounts, friends and invites
- Spectator mode, chat
- More heroes and alternate decks
- Bots to fill empty seats
- Native mobile app

---

## MVP acceptance checklist

- [ ] A guest can open the site and enter a display name
- [ ] A guest can create a room and get a room code
- [ ] Other guests can join with the code (2–4 players)
- [ ] Players pick heroes and ready up; the host starts the match
- [ ] The match follows `GAME_RULES.md`
- [ ] All legal actions work; illegal actions are rejected by the server
- [ ] All players see consistent public state
- [ ] Hands are visible only to their owner
- [ ] Players can reconnect without losing their match
- [ ] A complete match ends with a winner
- [ ] Completed matches are stored
- [ ] Works on desktop and mobile-sized browsers
