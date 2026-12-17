/** Shared helpers for tests that run a real server and real Socket.IO clients. */
import { seedRng, type GameView } from '@crypt-brawl/engine';
import { ClientEvents } from '@crypt-brawl/shared';
import type { AddressInfo } from 'node:net';
import { buildApp, type App, type AppOverrides } from './app.js';
import { loadConfig } from './config.js';
import { chooseRandomPlay, TestClient } from './test-client.js';

export class TestServer {
  private readonly clients: TestClient[] = [];

  private constructor(
    readonly app: App,
    readonly url: string,
  ) {}

  /** Bots play far faster than people, so the rate limit is lifted unless a test sets it. */
  static async start(env: Record<string, string> = {}, overrides: AppOverrides = {}) {
    const app = await buildApp(
      loadConfig({
        HOST: '127.0.0.1',
        PORT: '0',
        LOG_LEVEL: 'silent',
        RATE_LIMIT_PER_SECOND: '10000',
        RATE_LIMIT_BURST: '10000',
        ...env,
      }),
      overrides,
    );
    await app.http.listen({ host: '127.0.0.1', port: 0 });
    const { port } = app.http.server.address() as AddressInfo;
    return new TestServer(app, `http://127.0.0.1:${port}`);
  }

  /** A connected client with a session. */
  async player(name: string): Promise<TestClient> {
    const client = await TestClient.join(this.url, name);
    this.clients.push(client);
    return client;
  }

  /** A connected client without a session. */
  async connect(): Promise<TestClient> {
    const client = await TestClient.connect(this.url);
    this.clients.push(client);
    return client;
  }

  async close(): Promise<void> {
    for (const client of this.clients) client.close();
    await this.app.http.close();
  }
}

/** Creates a room with the given players, picks heroes in order, readies up and starts. */
export async function startMatch(players: TestClient[]): Promise<string> {
  const heroes = ['brakka', 'sella', 'mortis', 'ryn'] as const;
  const [host, ...others] = players;
  const { roomCode } = await host!.ok(ClientEvents.createRoom, {});
  for (const p of others) await p.ok(ClientEvents.joinRoom, { roomCode: roomCode.toLowerCase() });
  for (const [i, p] of players.entries()) {
    await p.ok(ClientEvents.pickHero, { heroId: heroes[i]! });
    await p.ok(ClientEvents.setReady, { ready: true });
  }
  await host!.ok(ClientEvents.startGame, {});
  for (const p of players) await p.waitFor(() => p.game !== null, `${p.playerId} game state`);
  return roomCode;
}

export const publicPart = (v: GameView) =>
  JSON.stringify([v.turnNumber, v.activePlayerId, v.playsRemaining, v.status, v.players]);

/**
 * Plays random legal cards until the match ends (or `stopAfter` plays). `afterEach` runs
 * once every player has seen the result of a play. Returns the number of plays.
 */
export async function playOut(
  players: TestClient[],
  options: { maxPlays?: number; stopAfter?: number; afterEach?: () => void | Promise<void> } = {},
): Promise<number> {
  const rng = seedRng('integration');
  const byId = new Map(players.map((p) => [p.playerId, p]));
  let plays = 0;
  let reference = players[0]!;
  while (reference.game!.status === 'playing') {
    if (plays === options.stopAfter) return plays;
    if (++plays > (options.maxPlays ?? 2_000)) throw new Error('match did not finish');
    const active = byId.get(reference.game!.activePlayerId)!;
    // Wait until the active player has seen the same public state as the last actor.
    const expected = publicPart(reference.game!);
    await active.waitFor(() => publicPart(active.game!) === expected, 'active player to sync');
    await active.ok(ClientEvents.playCard, chooseRandomPlay(active.game!, rng));
    reference = active;
    if (options.afterEach) {
      const now = publicPart(active.game!);
      for (const p of players)
        await p.waitFor(() => publicPart(p.game!) === now, 'everyone to sync');
      await options.afterEach();
    }
  }
  return plays;
}
