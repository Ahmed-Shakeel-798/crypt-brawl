import { seedRng, type GameView } from '@crypt-brawl/engine';
import { ClientEvents, type ErrorCode, type Result } from '@crypt-brawl/shared';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from './app.js';
import { loadConfig } from './config.js';
import { chooseRandomPlay, TestClient } from './test-client.js';

let app: App | undefined;
let clients: TestClient[] = [];

/** Bots play far faster than people, so tests lift the rate limit unless they are testing it. */
async function start(env: Record<string, string> = {}): Promise<string> {
  app = await buildApp(
    loadConfig({
      HOST: '127.0.0.1',
      PORT: '0',
      LOG_LEVEL: 'silent',
      RATE_LIMIT_PER_SECOND: '10000',
      RATE_LIMIT_BURST: '10000',
      ...env,
    }),
  );
  await app.http.listen({ host: '127.0.0.1', port: 0 });
  const { port } = app.http.server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

async function player(url: string, name: string): Promise<TestClient> {
  const client = await TestClient.join(url, name);
  clients.push(client);
  return client;
}

const errorCode = (result: Result<unknown>): ErrorCode | undefined =>
  result.ok ? undefined : result.error.code;

afterEach(async () => {
  for (const client of clients) client.close();
  clients = [];
  await app?.http.close();
  app = undefined;
});

/** Creates a room with the given players, picks heroes in order, readies up and starts. */
async function startMatch(players: TestClient[]): Promise<string> {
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

const publicPart = (v: GameView) =>
  JSON.stringify([v.turnNumber, v.activePlayerId, v.playsRemaining, v.status, v.players]);

/** Plays random legal cards until the match ends. Returns the number of plays. */
async function playOut(players: TestClient[], maxPlays = 2_000): Promise<number> {
  const rng = seedRng('integration');
  const byId = new Map(players.map((p) => [p.playerId, p]));
  let plays = 0;
  let reference = players[0]!;
  while (reference.game!.status === 'playing') {
    if (++plays > maxPlays) throw new Error('match did not finish');
    const active = byId.get(reference.game!.activePlayerId)!;
    // Wait until the active player has seen the same public state as the last actor.
    const expected = publicPart(reference.game!);
    await active.waitFor(() => publicPart(active.game!) === expected, 'active player to sync');
    await active.ok(ClientEvents.playCard, chooseRandomPlay(active.game!, rng));
    reference = active;
  }
  return plays;
}

describe('a full match over real sockets', () => {
  it('4 players create, join, ready up and play to a winner', async () => {
    const url = await start();
    const players = await Promise.all(['Ana', 'Ben', 'Cy', 'Di'].map((n) => player(url, n)));
    const roomCode = await startMatch(players);

    expect(players[0]!.room).toMatchObject({ code: roomCode, status: 'playing' });
    const plays = await playOut(players);
    expect(plays).toBeGreaterThan(10);

    for (const p of players) {
      await p.waitFor(
        () => p.game?.status === 'finished' && p.room?.status === 'finished',
        'finish',
      );
    }
    const winner = players[0]!.game!.winnerId;
    expect(players.map((p) => p.playerId)).toContain(winner);
    for (const p of players) {
      expect(p.game!.winnerId).toBe(winner);
      expect(p.events.at(-1)).toEqual({ type: 'GAME_FINISHED', winnerId: winner });
    }
  });

  it('never sends a player anything they should not see', async () => {
    const url = await start();
    const players = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => player(url, n)));
    await startMatch(players);
    await playOut(players);

    for (const p of players) {
      expect(p.gameStates.length).toBeGreaterThan(5);
      for (const view of p.gameStates) {
        expect(view.you?.id).toBe(p.playerId);
        const json = JSON.stringify(view);
        expect(json).not.toMatch(/"rng"|"seed"|"drawPile"/);
        expect(Object.keys(view.you!).sort()).toEqual(['hand', 'id']);
        for (const other of view.players) {
          expect(other).not.toHaveProperty('hand');
          expect(typeof other.handCount).toBe('number');
        }
      }
      for (const event of p.events) {
        if (event.type === 'CARDS_DRAWN')
          expect(Object.keys(event).sort()).toEqual(['count', 'playerId', 'reason', 'type']);
      }
    }
  });

  it('lets the host bring a finished room back to the lobby for a rematch', async () => {
    const url = await start();
    const players = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    await startMatch(players);
    await playOut(players);
    const [host, guest] = players;
    await host!.waitFor(() => host!.room?.status === 'finished', 'finished room');
    await host!.ok(ClientEvents.backToLobby, {});
    await guest!.waitFor(() => guest!.room?.status === 'lobby', 'lobby again');
    expect(guest!.room!.seats.map((s) => s.ready)).toEqual([false, false]);
  });
});

describe('room state delivery', () => {
  it('sends the room to its creator and to each joiner straight away', async () => {
    const url = await start();
    const [ana, ben] = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    const { roomCode } = await ana!.ok(ClientEvents.createRoom, {});
    await ana!.waitFor(() => ana!.room?.code === roomCode, 'creator gets the room');
    await ben!.ok(ClientEvents.joinRoom, { roomCode });
    await ben!.waitFor(() => ben!.room?.seats.length === 2, 'joiner gets the room');
    await ana!.waitFor(() => ana!.room?.seats.length === 2, 'host sees the joiner');
  });

  it('tells a player who leaves that they have no room', async () => {
    const url = await start();
    const ana = await player(url, 'Ana');
    await ana.ok(ClientEvents.createRoom, {});
    await ana.waitFor(() => ana.room !== null, 'room');
    await ana.ok(ClientEvents.leaveRoom, {});
    await ana.waitFor(() => ana.room === null, 'no room');
  });
});

describe('reconnecting', () => {
  it('a player who drops mid-match can resume with their token and keep playing', async () => {
    const url = await start();
    const [ana, ben] = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    const roomCode = await startMatch([ana!, ben!]);
    const handBefore = ben!.game!.you!.hand.map((c) => c.uid);

    ben!.close();
    await ana!.waitFor(
      () => ana!.room?.seats.find((s) => s.id === ben!.playerId)?.connected === false,
      'Ben shown as disconnected',
    );

    const again = await TestClient.connect(url);
    clients.push(again);
    const resumed = await again.ok(ClientEvents.resumeSession, { token: ben!.token });
    expect(resumed).toMatchObject({
      session: { playerId: ben!.playerId, displayName: 'Ben' },
      roomCode,
    });
    await again.waitFor(() => again.game !== null, 'game state after resume');
    expect(again.game!.you!.hand.map((c) => c.uid)).toEqual(handBefore);
    await ana!.waitFor(
      () => ana!.room?.seats.find((s) => s.id === ben!.playerId)?.connected === true,
      'Ben shown as connected',
    );
    again.playerId = ben!.playerId;
    await playOut([ana!, again]);
  });

  it('forfeits a player who does not come back in time', async () => {
    const url = await start({ FORFEIT_TIMEOUT_MS: '150' });
    const [ana, ben] = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    await startMatch([ana!, ben!]);
    ben!.close();
    await ana!.waitFor(() => ana!.game?.status === 'finished', 'forfeit');
    expect(ana!.game!.winnerId).toBe(ana!.playerId);
    expect(ana!.events).toContainEqual({
      type: 'PLAYER_KNOCKED_OUT',
      playerId: ben!.playerId,
      reason: 'disconnected',
    });
  });

  it('keeps a player connected while any of their tabs is open', async () => {
    const url = await start({ LOBBY_TIMEOUT_MS: '100' });
    const ana = await player(url, 'Ana');
    const { roomCode } = await ana.ok(ClientEvents.createRoom, {});
    const tab2 = await TestClient.connect(url);
    clients.push(tab2);
    await tab2.ok(ClientEvents.resumeSession, { token: ana.token });
    await tab2.waitFor(() => tab2.room?.code === roomCode, 'second tab sees the room');
    ana.close();
    await new Promise((r) => setTimeout(r, 250));
    expect(app!.gateway.rooms.get(roomCode)!.seats[0]!.connected).toBe(true);
  });

  it('removes a player from the lobby after the lobby timeout', async () => {
    const url = await start({ LOBBY_TIMEOUT_MS: '100' });
    const [ana, ben] = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    const { roomCode } = await ana!.ok(ClientEvents.createRoom, {});
    await ben!.ok(ClientEvents.joinRoom, { roomCode });
    ben!.close();
    await ana!.waitFor(() => ana!.room?.seats.length === 1, 'Ben removed');

    const again = await TestClient.connect(url);
    clients.push(again);
    expect(await again.ok(ClientEvents.resumeSession, { token: ben!.token })).toMatchObject({
      roomCode: null,
    });
  });
});

describe('command handling', () => {
  it('requires a session for room commands', async () => {
    const url = await start();
    const anon = await TestClient.connect(url);
    clients.push(anon);
    expect(errorCode(await anon.call(ClientEvents.createRoom, {}))).toBe('NO_SESSION');
    expect(errorCode(await anon.call(ClientEvents.resumeSession, { token: 'nope' }))).toBe(
      'SESSION_NOT_FOUND',
    );
  });

  it('rejects malformed payloads with BAD_REQUEST', async () => {
    const url = await start();
    const ana = await player(url, 'Ana');
    const bad = (await ana.call(ClientEvents.joinRoom, { roomCode: '!!' })) as Result<object>;
    expect(errorCode(bad)).toBe('BAD_REQUEST');
    const extra = await ana.call(ClientEvents.setReady, { ready: true, hp: 99 } as never);
    expect(errorCode(extra)).toBe('BAD_REQUEST');
    expect(errorCode(await ana.call(ClientEvents.createSession, { displayName: '' }))).toBe(
      'BAD_REQUEST',
    );
  });

  it('reports room errors and engine errors with their codes', async () => {
    const url = await start();
    const [ana, ben] = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    expect(errorCode(await ana!.call(ClientEvents.joinRoom, { roomCode: 'ZZZZZ' }))).toBe(
      'ROOM_NOT_FOUND',
    );
    await startMatch([ana!, ben!]);
    const waiting = [ana!, ben!].find((p) => p.playerId !== ana!.game!.activePlayerId)!;
    const card = waiting.game!.you!.hand[0]!;
    expect(errorCode(await waiting.call(ClientEvents.playCard, { cardUid: card.uid }))).toBe(
      'NOT_YOUR_TURN',
    );
  });

  it('rate-limits a client that sends too many commands', async () => {
    const url = await start({ RATE_LIMIT_PER_SECOND: '1', RATE_LIMIT_BURST: '3' });
    const ana = await player(url, 'Ana'); // uses 1 token
    const results = await Promise.all(
      Array.from({ length: 4 }, () => ana.call(ClientEvents.setReady, { ready: false })),
    );
    expect(results.map(errorCode)).toEqual([
      'NOT_IN_ROOM',
      'NOT_IN_ROOM',
      'RATE_LIMITED',
      'RATE_LIMITED',
    ]);
  });

  it('ignores commands sent without an acknowledgement callback', async () => {
    const url = await start();
    const ana = await player(url, 'Ana');
    (ana.socket as unknown as { emit(e: string, p: unknown): void }).emit(
      ClientEvents.createRoom,
      {},
    );
    expect((await ana.call(ClientEvents.leaveRoom, {})).ok).toBe(false);
  });
});
