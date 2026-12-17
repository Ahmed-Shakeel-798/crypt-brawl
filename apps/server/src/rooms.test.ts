import { cardNeeds, RULES, type GameEvent } from '@crypt-brawl/engine';
import { CATALOG } from '@crypt-brawl/game-data';
import type { Result } from '@crypt-brawl/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomManager, type Room } from './rooms.js';

const alice = { id: 'alice', displayName: 'Alice' };
const bob = { id: 'bob', displayName: 'Bob' };
const cara = { id: 'cara', displayName: 'Cara' };
const dan = { id: 'dan', displayName: 'Dan' };
const eve = { id: 'eve', displayName: 'Eve' };

function expectOk<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result;
}
const codeOf = (result: Result<unknown>) => (result.ok ? undefined : result.error.code);

let changes: Array<{ room: Room; events: GameEvent[] }>;
let removed: string[];
let rooms: RoomManager;

beforeEach(() => {
  vi.useFakeTimers();
  changes = [];
  removed = [];
  rooms = new RoomManager({
    catalog: CATALOG,
    forfeitTimeoutMs: RULES.forfeitTimeoutMs,
    lobbyTimeoutMs: 30_000,
    onChange: (room, events) => changes.push({ room, events }),
    onRemoved: (playerId) => removed.push(playerId),
    newSeed: () => 'fixed-seed',
  });
});
afterEach(() => {
  rooms.dispose();
  vi.useRealTimers();
});

/** Alice hosts; Bob joins; both pick heroes and ready up. */
function readyRoom(): string {
  const { roomCode } = expectOk(rooms.create(alice));
  expectOk(rooms.join(bob, roomCode));
  expectOk(rooms.pickHero('alice', 'brakka'));
  expectOk(rooms.pickHero('bob', 'ryn'));
  expectOk(rooms.setReady('alice', true));
  expectOk(rooms.setReady('bob', true));
  return roomCode;
}

describe('creating and joining', () => {
  it('creates a room with a 5-character code and the creator as host', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    expect(roomCode).toMatch(/^[A-Z2-9]{5}$/);
    const room = rooms.get(roomCode)!;
    expect(room).toMatchObject({ hostId: 'alice', status: 'lobby' });
    expect(room.seats.map((s) => s.id)).toEqual(['alice']);
  });

  it('seats players in join order, up to 4', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    for (const p of [bob, cara, dan]) expectOk(rooms.join(p, roomCode));
    expect(rooms.get(roomCode)!.seats.map((s) => s.id)).toEqual(['alice', 'bob', 'cara', 'dan']);
    expect(codeOf(rooms.join(eve, roomCode))).toBe('ROOM_FULL');
  });

  it('rejects unknown codes and rooms already playing', () => {
    expect(codeOf(rooms.join(bob, 'ZZZZZ'))).toBe('ROOM_NOT_FOUND');
    const roomCode = readyRoom();
    expectOk(rooms.start('alice'));
    expect(codeOf(rooms.join(cara, roomCode))).toBe('ROOM_IN_PROGRESS');
  });

  it('treats joining your own room again as a no-op', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    expectOk(rooms.join(alice, roomCode));
    expect(rooms.get(roomCode)!.seats).toHaveLength(1);
  });

  it('moves a player who joins another room out of the first one', () => {
    const first = expectOk(rooms.create(alice)).roomCode;
    expectOk(rooms.join(bob, first));
    const second = expectOk(rooms.create(cara)).roomCode;
    expectOk(rooms.join(bob, second));
    expect(rooms.get(first)!.seats.map((s) => s.id)).toEqual(['alice']);
    expect(rooms.roomOf('bob')?.code).toBe(second);
  });
});

describe('lobby', () => {
  it('keeps heroes unique', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    expectOk(rooms.join(bob, roomCode));
    expectOk(rooms.pickHero('alice', 'sella'));
    expect(codeOf(rooms.pickHero('bob', 'sella'))).toBe('HERO_TAKEN');
    expectOk(rooms.pickHero('alice', null));
    expectOk(rooms.pickHero('bob', 'sella'));
  });

  it('requires a hero to be ready, and changing hero clears ready', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    expect(codeOf(rooms.setReady('alice', true))).toBe('NO_HERO');
    expectOk(rooms.pickHero('alice', 'mortis'));
    expectOk(rooms.setReady('alice', true));
    expectOk(rooms.pickHero('alice', 'ryn'));
    expect(rooms.get(roomCode)!.seats[0]!.ready).toBe(false);
  });

  it('only lets the host start, with 2+ ready and connected players', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    expectOk(rooms.pickHero('alice', 'brakka'));
    expectOk(rooms.setReady('alice', true));
    expect(codeOf(rooms.start('alice'))).toBe('NOT_READY'); // alone
    expectOk(rooms.join(bob, roomCode));
    expect(codeOf(rooms.start('alice'))).toBe('NOT_READY'); // Bob not ready
    expectOk(rooms.pickHero('bob', 'sella'));
    expectOk(rooms.setReady('bob', true));
    expect(codeOf(rooms.start('bob'))).toBe('NOT_HOST');
    rooms.setConnected('bob', false);
    expect(codeOf(rooms.start('alice'))).toBe('NOT_READY'); // Bob disconnected
    rooms.setConnected('bob', true);
    expectOk(rooms.start('alice'));
  });

  it('passes host to the next player when the host leaves, and deletes empty rooms', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    expectOk(rooms.join(bob, roomCode));
    expectOk(rooms.leave('alice'));
    expect(rooms.get(roomCode)!.hostId).toBe('bob');
    expectOk(rooms.leave('bob'));
    expect(rooms.get(roomCode)).toBeUndefined();
    expect(rooms.roomCount).toBe(0);
  });

  it('removes a disconnected player after the lobby timeout', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    expectOk(rooms.join(bob, roomCode));
    rooms.setConnected('bob', false);
    vi.advanceTimersByTime(29_999);
    expect(rooms.get(roomCode)!.seats).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(rooms.get(roomCode)!.seats.map((s) => s.id)).toEqual(['alice']);
    expect(removed).toEqual(['bob']);
  });

  it('keeps the seat if the player reconnects in time', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    expectOk(rooms.join(bob, roomCode));
    rooms.setConnected('bob', false);
    vi.advanceTimersByTime(20_000);
    rooms.setConnected('bob', true);
    vi.advanceTimersByTime(60_000);
    expect(rooms.get(roomCode)!.seats).toHaveLength(2);
  });
});

describe('matches', () => {
  it('starts a match in seat order and reports the setup events', () => {
    const roomCode = readyRoom();
    changes = [];
    expectOk(rooms.start('alice'));
    const room = rooms.get(roomCode)!;
    expect(room.status).toBe('playing');
    expect(room.game!.players.map((p) => [p.id, p.heroId])).toEqual([
      ['alice', 'brakka'],
      ['bob', 'ryn'],
    ]);
    expect(changes.at(-1)!.events[0]?.type).toBe('GAME_STARTED');
  });

  it('passes plays to the engine and returns its errors', () => {
    const roomCode = readyRoom();
    expectOk(rooms.start('alice'));
    const game = rooms.get(roomCode)!.game!;
    const waiting = game.players.find((p) => p.id !== game.activePlayerId)!;
    expect(codeOf(rooms.play(waiting.id, waiting.hand[0]!.uid))).toBe('NOT_YOUR_TURN');
    expect(codeOf(rooms.play('cara', 'x'))).toBe('NOT_IN_ROOM');
  });

  it('turns leaving mid-match into a forfeit and ends a 2-player match', () => {
    const roomCode = readyRoom();
    expectOk(rooms.start('alice'));
    expectOk(rooms.leave('alice'));
    const room = rooms.get(roomCode)!;
    expect(room.status).toBe('finished');
    expect(room.game!.winnerId).toBe('bob');
    expect(room.hostId).toBe('bob');
    expect(room.seats.find((s) => s.id === 'alice')!.left).toBe(true);
    expect(rooms.roomOf('alice')).toBeUndefined();
    expect(changes.at(-1)!.events.map((e) => e.type)).toEqual([
      'PLAYER_KNOCKED_OUT',
      'GAME_FINISHED',
    ]);
  });

  it(`forfeits a player who stays disconnected for ${RULES.forfeitTimeoutMs / 1000}s`, () => {
    const roomCode = readyRoom();
    expectOk(rooms.start('alice'));
    rooms.setConnected('bob', false);
    vi.advanceTimersByTime(RULES.forfeitTimeoutMs - 1);
    expect(rooms.get(roomCode)!.status).toBe('playing');
    vi.advanceTimersByTime(1);
    const room = rooms.get(roomCode)!;
    expect(room.status).toBe('finished');
    expect(room.game!.winnerId).toBe('alice');
    // Bob keeps his seat (he may come back to see the result).
    expect(rooms.roomOf('bob')?.code).toBe(roomCode);
  });

  it('cancels the forfeit when the player reconnects in time', () => {
    const roomCode = readyRoom();
    expectOk(rooms.start('alice'));
    rooms.setConnected('bob', false);
    vi.advanceTimersByTime(RULES.forfeitTimeoutMs - 1_000);
    rooms.setConnected('bob', true);
    vi.advanceTimersByTime(RULES.forfeitTimeoutMs * 2);
    expect(rooms.get(roomCode)!.status).toBe('playing');
  });

  it('lets the host return a finished room to the lobby, dropping players who left', () => {
    const { roomCode } = expectOk(rooms.create(alice));
    expectOk(rooms.join(bob, roomCode));
    expectOk(rooms.join(cara, roomCode));
    expectOk(rooms.pickHero('alice', 'brakka'));
    expectOk(rooms.pickHero('bob', 'ryn'));
    expectOk(rooms.pickHero('cara', 'sella'));
    for (const id of ['alice', 'bob', 'cara']) expectOk(rooms.setReady(id, true));
    expectOk(rooms.start('alice'));
    expect(codeOf(rooms.backToLobby('alice'))).toBe('WRONG_PHASE');
    expectOk(rooms.leave('cara'));
    expectOk(rooms.leave('bob'));
    const room = rooms.get(roomCode)!;
    expect(room.status).toBe('finished');
    expect(codeOf(rooms.backToLobby('bob'))).toBe('NOT_IN_ROOM');
    expectOk(rooms.backToLobby('alice'));
    expect(room).toMatchObject({ status: 'lobby', game: null });
    expect(room.seats.map((s) => [s.id, s.ready, s.heroId])).toEqual([['alice', false, 'brakka']]);
  });
});

describe('sweep', () => {
  it('deletes rooms where nobody has been connected for the idle period', () => {
    const now = { t: 0 };
    const local = new RoomManager({
      catalog: CATALOG,
      forfeitTimeoutMs: 1_000,
      lobbyTimeoutMs: 10 ** 9,
      onChange: () => {},
      now: () => now.t,
    });
    const busy = expectOk(local.create(alice)).roomCode;
    const idle = expectOk(local.create(bob)).roomCode;
    local.setConnected('bob', false);
    now.t = 5_000;
    expect(local.sweep(10_000)).toBe(0);
    now.t = 20_000;
    expect(local.sweep(10_000)).toBe(1);
    expect(local.get(idle)).toBeUndefined();
    expect(local.get(busy)).toBeDefined();
    expect(local.roomOf('bob')).toBeUndefined();
    local.dispose();
  });
});

describe('restoring matches after a restart', () => {
  type Call = [string, ...unknown[]];
  const fakeLog = () => {
    const calls: Call[] = [];
    return {
      calls,
      log: {
        started: (m: unknown) => calls.push(['started', m]),
        action: (id: string, e: unknown) => calls.push(['action', id, e]),
        finished: (id: string, e: unknown) => calls.push(['finished', id, e]),
        abandoned: (id: string) => calls.push(['abandoned', id]),
      },
    };
  };

  /** Plays a real match for a few actions and returns what the log received. */
  function recordMatch(plays: number) {
    const { calls, log } = fakeLog();
    const source = new RoomManager({
      catalog: CATALOG,
      forfeitTimeoutMs: 1_000,
      lobbyTimeoutMs: 1_000,
      onChange: () => {},
      log,
      newSeed: () => 'restore-seed',
    });
    const roomCode = readyRoomOn(source);
    expectOk(source.start('alice'));
    for (let i = 0; i < plays; i++) {
      const game = source.get(roomCode)!.game!;
      const me = game.players.find((p) => p.id === game.activePlayerId)!;
      const target = game.players.find((p) => p.id !== me.id)!.id;
      const card = me.hand[0]!;
      const needs = cardNeeds(CATALOG.cards[card.cardId]!);
      expectOk(
        source.play(me.id, card.uid, {
          ...(needs.target ? { target } : {}),
          ...(needs.hits ? { hitTargets: Array<string>(needs.hits).fill(target) } : {}),
        }),
      );
      if (source.get(roomCode)!.status !== 'playing') break;
    }
    const started = calls.find((c) => c[0] === 'started')![1] as {
      id: string;
      roomCode: string;
      seed: string;
      startedAt: Date;
      players: Array<{
        seat: number;
        playerId: string;
        displayName: string;
        heroId: 'brakka' | 'ryn';
      }>;
    };
    const actions = calls.filter((c) => c[0] === 'action').map((c) => c[2]) as Parameters<
      RoomManager['restore']
    >[0]['actions'];
    const saved = { ...started, actions };
    source.dispose();
    return { saved, game: source.get(roomCode)!.game! };
  }

  function readyRoomOn(manager: RoomManager): string {
    const { roomCode } = expectOk(manager.create(alice));
    expectOk(manager.join(bob, roomCode));
    expectOk(manager.pickHero('alice', 'brakka'));
    expectOk(manager.pickHero('bob', 'ryn'));
    expectOk(manager.setReady('alice', true));
    expectOk(manager.setReady('bob', true));
    return roomCode;
  }

  const fresh = () => {
    const f = fakeLog();
    return {
      ...f,
      manager: new RoomManager({
        catalog: CATALOG,
        forfeitTimeoutMs: 1_000,
        lobbyTimeoutMs: 1_000,
        onChange: () => {},
        log: f.log,
      }),
    };
  };

  it('rebuilds the exact game state with everyone disconnected', () => {
    const { saved, game } = recordMatch(3);
    const { manager } = fresh();
    expect(manager.restore(saved)).toBeNull();
    const room = manager.get(saved.roomCode)!;
    expect(room.game).toEqual(game);
    expect(room).toMatchObject({ status: 'playing', restored: true, hostId: 'alice' });
    expect(room.seats.map((s) => [s.id, s.connected])).toEqual([
      ['alice', false],
      ['bob', false],
    ]);
    expect(manager.roomOf('bob')?.code).toBe(saved.roomCode);
    manager.dispose();
  });

  it('starts forfeit clocks only once the first player comes back', () => {
    const { saved } = recordMatch(2);
    const { manager } = fresh();
    manager.restore(saved);
    vi.advanceTimersByTime(10_000);
    expect(manager.get(saved.roomCode)!.status).toBe('playing'); // nobody forfeited yet
    manager.setConnected('alice', true);
    vi.advanceTimersByTime(1_000);
    const room = manager.get(saved.roomCode)!;
    expect(room.status).toBe('finished');
    expect(room.game!.winnerId).toBe('alice'); // Bob never came back
    manager.dispose();
  });

  it('marks a match that no longer replays as abandoned', () => {
    const { saved } = recordMatch(3);
    const { manager, calls } = fresh();
    const broken = { ...saved, actions: saved.actions.slice(1) };
    expect(manager.restore(broken)).toMatch(/does not replay/);
    expect(calls).toEqual([['abandoned', saved.id]]);
    expect(manager.get(saved.roomCode)).toBeUndefined();
  });

  it('records the end of a match whose final write was lost', () => {
    const { saved, game } = recordMatch(200);
    expect(game.status).toBe('finished');
    const { manager, calls } = fresh();
    expect(manager.restore(saved)).toBeNull();
    expect(manager.get(saved.roomCode)).toBeUndefined();
    expect(calls).toEqual([
      ['finished', saved.id, expect.objectContaining({ winnerId: game.winnerId })],
    ]);
  });

  it('marks a restored match nobody returns to as abandoned when its room is swept', () => {
    const { saved } = recordMatch(1);
    const now = { t: 0 };
    const f = fakeLog();
    const manager = new RoomManager({
      catalog: CATALOG,
      forfeitTimeoutMs: 1_000,
      lobbyTimeoutMs: 1_000,
      onChange: () => {},
      log: f.log,
      now: () => now.t,
    });
    manager.restore(saved);
    now.t = 20_000;
    expect(manager.sweep(10_000)).toBe(1);
    expect(f.calls).toEqual([['abandoned', saved.id]]);
  });
});
