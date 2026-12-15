import {
  applyAction,
  cardNeeds,
  createGame,
  viewFor,
  type GameAction,
  type HeroId,
} from '@crypt-brawl/engine';
import { CATALOG } from '@crypt-brawl/game-data';
import { ClientEvents, type ErrorCode, type Result } from '@crypt-brawl/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { playOut, startMatch, TestServer } from './test-server.js';

let server: TestServer | undefined;

async function start(env: Record<string, string> = {}): Promise<string> {
  server = await TestServer.start(env);
  return server.url;
}

const player = (_url: string, name: string) => server!.player(name);
const connect = () => server!.connect();

const errorCode = (result: Result<unknown>): ErrorCode | undefined =>
  result.ok ? undefined : result.error.code;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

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
    const roomCode = await startMatch(players);

    // After every play, compare what each client holds with the server's hidden cards.
    let checks = 0;
    const checkAgainstServer = () => {
      const game = server!.app.gateway.rooms.get(roomCode)!.game!;
      for (const viewer of players) {
        const seen = JSON.stringify(viewer.game);
        for (const other of game.players) {
          const hidden = [...other.drawPile, ...(other.id === viewer.playerId ? [] : other.hand)];
          for (const card of hidden) {
            if (seen.includes(`"${card.uid}"`)) {
              throw new Error(`${viewer.playerId} was sent hidden card ${card.uid} of ${other.id}`);
            }
          }
        }
        checks++;
      }
    };
    checkAgainstServer();
    await playOut(players, { afterEach: checkAgainstServer });
    expect(checks).toBeGreaterThan(30);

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

    const again = await connect();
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

  it('the active player can drop mid-turn and finish the same turn after resuming', async () => {
    const url = await start();
    const players = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    await startMatch(players);
    const active = players.find((p) => p.playerId === p.game!.activePlayerId)!;
    const before = active.game!;
    active.close();

    const again = await connect();
    await again.ok(ClientEvents.resumeSession, { token: active.token });
    await again.waitFor(() => again.game !== null, 'game after resume');
    expect(again.game).toEqual(before); // same turn, same plays left, same hand
    const opponent = before.players.find((p) => p.id !== active.playerId)!.id;
    const card = before.you!.hand.find(
      (c) => !['ryn.tailwind', 'sella.flicker'].includes(c.cardId),
    )!;
    const result = await again.call(ClientEvents.playCard, {
      cardUid: card.uid,
      choices: { target: opponent },
    });
    expect([undefined, 'INVALID_CHOICE']).toContain(errorCode(result));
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
    const tab2 = await connect();
    await tab2.ok(ClientEvents.resumeSession, { token: ana.token });
    await tab2.waitFor(() => tab2.room?.code === roomCode, 'second tab sees the room');
    ana.close();
    await new Promise((r) => setTimeout(r, 250));
    expect(server!.app.gateway.rooms.get(roomCode)!.seats[0]!.connected).toBe(true);
  });

  it('removes a player from the lobby after the lobby timeout', async () => {
    const url = await start({ LOBBY_TIMEOUT_MS: '100' });
    const [ana, ben] = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    const { roomCode } = await ana!.ok(ClientEvents.createRoom, {});
    await ben!.ok(ClientEvents.joinRoom, { roomCode });
    ben!.close();
    await ana!.waitFor(() => ana!.room?.seats.length === 1, 'Ben removed');

    const again = await connect();
    expect(await again.ok(ClientEvents.resumeSession, { token: ben!.token })).toMatchObject({
      roomCode: null,
    });
  });
});

describe('commands arriving at the same time', () => {
  it('plays a double-submitted card only once', async () => {
    const url = await start();
    const players = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    await startMatch(players);
    const active = players.find((p) => p.playerId === p.game!.activePlayerId)!;
    // A card that needs no choices, so both submissions are identical and valid on their own.
    const view = active.game!;
    const card = view.you!.hand[0]!;
    const opponent = view.players.find((p) => p.id !== active.playerId)!.id;
    const payload = { cardUid: card.uid, choices: { target: opponent } };
    const results = await Promise.all([
      active.call(ClientEvents.playCard, payload),
      active.call(ClientEvents.playCard, payload),
    ]);
    const codes = results.map(errorCode);
    // The first wins; the second finds the card gone or the turn over (or, for a card that
    // takes no target, is rejected for its choices). Never both succeed.
    expect(codes.filter((c) => c === undefined).length).toBeLessThanOrEqual(1);
    expect(codes.filter((c) => c !== undefined).length).toBeGreaterThanOrEqual(1);
    const room = server!.app.gateway.rooms.roomOf(active.playerId)!;
    const played = room.match!.actions.filter(
      (a) => a.action.type === 'PLAY_CARD' && a.action.cardUid === card.uid,
    );
    expect(played.length).toBe(codes.filter((c) => c === undefined).length);
  });

  it('applies plays from both players in one consistent order when they all arrive at once', async () => {
    const url = await start();
    const players = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    await startMatch(players);
    // Everyone fires every card in hand at the same time, each with valid choices for that card,
    // so the only possible rejections are about timing.
    const shots = players.flatMap((p) => {
      const opponent = players.find((o) => o !== p)!.playerId;
      return p.game!.you!.hand.map((card) => {
        const needs = cardNeeds(CATALOG.cards[card.cardId]!);
        const choices = {
          ...(needs.target ? { target: opponent } : {}),
          ...(needs.hits ? { hitTargets: Array<string>(needs.hits).fill(opponent) } : {}),
        };
        return p.call(ClientEvents.playCard, { cardUid: card.uid, choices });
      });
    });
    const codes = (await Promise.all(shots)).map(errorCode);
    expect(codes).toContain(undefined); // the active player's first card always lands
    for (const code of codes.filter((c) => c !== undefined)) {
      expect(['NOT_YOUR_TURN', 'CARD_NOT_IN_HAND', 'GAME_OVER']).toContain(code);
    }

    // The server's record must replay exactly, and every client must end up seeing it.
    const room = server!.app.gateway.rooms.roomOf(players[0]!.playerId)!;
    const setup = room.match!.actions[0]!.action as {
      players: Array<{ id: string; heroId: HeroId }>;
    };
    let state = createGame({ seed: room.match!.seed, players: setup.players }, CATALOG).state;
    for (const { action } of room.match!.actions.slice(1)) {
      const result = applyAction(state, action as GameAction, CATALOG);
      if (!result.ok) throw new Error(result.error.message);
      state = result.state;
    }
    expect(state).toEqual(room.game);
    for (const p of players) {
      await p.waitFor(
        () => JSON.stringify(p.game) === JSON.stringify(viewFor(room.game!, p.playerId)),
        'sync',
      );
    }
  });

  it('gives the last seat to exactly one of two racing joiners', async () => {
    const url = await start();
    const [host, b, c, d, e] = await Promise.all(
      ['A', 'B', 'C', 'D', 'E'].map((n) => player(url, n)),
    );
    const { roomCode } = await host!.ok(ClientEvents.createRoom, {});
    await b!.ok(ClientEvents.joinRoom, { roomCode });
    await c!.ok(ClientEvents.joinRoom, { roomCode });
    const results = await Promise.all(
      [d, e].map((p) => p!.call(ClientEvents.joinRoom, { roomCode })),
    );
    expect(results.map(errorCode).sort()).toEqual(['ROOM_FULL', undefined]);
    expect(server!.app.gateway.rooms.get(roomCode)!.seats).toHaveLength(4);
  });

  it('starts a match once when Start is pressed twice', async () => {
    const url = await start();
    const [ana, ben] = await Promise.all(['Ana', 'Ben'].map((n) => player(url, n)));
    const { roomCode } = await ana!.ok(ClientEvents.createRoom, {});
    await ben!.ok(ClientEvents.joinRoom, { roomCode });
    for (const [p, hero] of [
      [ana!, 'ryn'],
      [ben!, 'sella'],
    ] as const) {
      await p.ok(ClientEvents.pickHero, { heroId: hero });
      await p.ok(ClientEvents.setReady, { ready: true });
    }
    const results = await Promise.all([
      ana!.call(ClientEvents.startGame, {}),
      ana!.call(ClientEvents.startGame, {}),
    ]);
    expect(results.map(errorCode).sort()).toEqual(['WRONG_PHASE', undefined]);
    await ana!.waitFor(() => ana!.game !== null, 'game');
    expect(ana!.events.filter((e) => e.type === 'GAME_STARTED')).toHaveLength(1);
  });
});

describe('command handling', () => {
  it('requires a session for room commands', async () => {
    await start();
    const anon = await connect();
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
