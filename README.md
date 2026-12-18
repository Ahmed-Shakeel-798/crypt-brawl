# Crypt Brawl

An original, real-time, 2–4 player free-for-all card game for the web.

**Play:** https://crypt-brawl-daln.onrender.com (free hosting: the first visit after a quiet spell takes about a minute to wake up)
Guests create a room, share the code, pick a hero and brawl until one hero is left standing.

- How it works (architecture and flow): [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Rules: [`docs/GAME_RULES.md`](docs/GAME_RULES.md)
- Heroes and cards: [`docs/CARD_CATALOG.md`](docs/CARD_CATALOG.md)
- Client/server messages: [`docs/PROTOCOL.md`](docs/PROTOCOL.md)
- Match log and replays: [`docs/MATCH_LOG.md`](docs/MATCH_LOG.md)
- Deploying (Render + Neon): [`docs/DEPLOY.md`](docs/DEPLOY.md)
- Card art and hero portraits: [`docs/ART.md`](docs/ART.md)
- Plan, decisions and progress: [`TODO.md`](TODO.md)

All heroes, cards, names and artwork are original to this project.

## Development

Requires Node 22 and pnpm 10 (`corepack enable` installs the right pnpm).

```bash
pnpm install
pnpm dev        # game server on :3001, web app on http://localhost:5173
                # open it in two browser windows (or a private window) to play
pnpm check      # lint, format check, typecheck, tests, build
pnpm e2e        # browser tests: builds, starts the servers, plays matches in Chromium
pnpm --filter @crypt-brawl/server replay --latest   # replay a recorded match (needs DATABASE_URL)
pnpm --filter @crypt-brawl/simulator report   # balance report (60,000 simulated matches)
```

Or with Docker: `docker compose up` (game, web app and PostgreSQL), then open http://localhost:5173.

Matches are recorded in PostgreSQL as they are played when `DATABASE_URL` is set (see
`apps/server/.env.example`); without it the game runs the same, it just doesn't keep history or survive restarts.

| Path                 | What it is                                                  |
| -------------------- | ----------------------------------------------------------- |
| `apps/server`        | Game server: Fastify (HTTP) + Socket.IO (real-time)         |
| `apps/web`           | Web client: React + Vite + Tailwind                         |
| `packages/engine`    | Rules engine: pure TypeScript, no I/O                       |
| `packages/game-data` | Heroes and cards as data                                    |
| `packages/shared`    | Client/server protocol: event names, Zod schemas, types     |
| `packages/simulator` | Random-play simulation, balance report, rule scenario tests |
| `e2e`                | Browser tests (Playwright) against the production builds    |
