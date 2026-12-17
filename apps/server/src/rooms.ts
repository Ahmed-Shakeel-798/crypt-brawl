import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import {
  applyAction,
  createGame,
  replayMatch,
  RULES,
  type ActionResult,
  type Catalog,
  type GameAction,
  type GameEvent,
  type GameState,
  type HeroId,
  type PlayChoices,
} from '@crypt-brawl/engine';
import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type ErrorCode,
  type Result,
  type RoomStatus,
  type RoomView,
  type SeatView,
} from '@crypt-brawl/shared';
import type { LoggedAction, MatchLog, PlayerResult } from './db/match-log.js';

export type Seat = SeatView;

/** The match in progress: everything needed to replay it (also written to the match log). */
export interface ActiveMatch {
  id: string;
  seed: string;
  startedAt: Date;
  players: Array<{ id: string; heroId: HeroId }>;
  /** Actions after setup, in order; `seq` starts at 1 (0 is the setup). */
  actions: LoggedAction[];
}

/** A match in progress read back from the match log (see restore()). */
export interface SavedMatch {
  id: string;
  roomCode: string;
  seed: string;
  startedAt: Date;
  players: Array<{ seat: number; playerId: string; displayName: string; heroId: HeroId }>;
  actions: LoggedAction[];
}

export interface Room {
  code: string;
  hostId: string;
  status: RoomStatus;
  seats: Seat[];
  game: GameState | null;
  match: ActiveMatch | null;
  /** Rebuilt after a restart and nobody has come back yet: forfeit timers wait for that. */
  restored: boolean;
  /** Disconnect timers by player id (lobby removal or match forfeit). */
  timers: Map<string, ReturnType<typeof setTimeout>>;
  lastActivity: number;
}

export interface RoomManagerOptions {
  catalog: Catalog;
  forfeitTimeoutMs: number;
  lobbyTimeoutMs: number;
  /** Called after every change to a room, with any game events it produced. */
  onChange: (room: Room, events: GameEvent[]) => void;
  /** Receives every match as it is played: start, each action, end. */
  log?: MatchLog;
  /** Stored with each match (see RULES_VERSION in game-data). */
  rulesVersion?: string;
  /** Called when a player is removed from a room without asking (lobby timeout). */
  onRemoved?: (playerId: string, room: Room) => void;
  now?: () => number;
  /** Secret per-match seed; injectable for tests. */
  newSeed?: () => string;
}

const fail = (code: ErrorCode, message: string): Result<never> => ({
  ok: false,
  error: { code, message },
});
const ok = <T extends object>(value: T = {} as T): Result<T> => ({ ok: true, ...value });

function newRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * Rooms, lobbies and matches. Knows nothing about sockets: the gateway calls these methods
 * and broadcasts whatever `onChange` reports. Every method runs synchronously, so each
 * command is applied to a room atomically.
 */
export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly playerRooms = new Map<string, string>();
  private readonly now: () => number;
  private readonly newSeed: () => string;

  constructor(private readonly options: RoomManagerOptions) {
    this.now = options.now ?? Date.now;
    this.newSeed = options.newSeed ?? (() => randomBytes(16).toString('hex'));
  }

  // -------------------------------------------------------------------------
  // Queries
  // -------------------------------------------------------------------------

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  roomOf(playerId: string): Room | undefined {
    const code = this.playerRooms.get(playerId);
    return code === undefined ? undefined : this.rooms.get(code);
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  static view(room: Room): RoomView {
    return {
      code: room.code,
      hostId: room.hostId,
      status: room.status,
      seats: room.seats.map((s) => ({ ...s })),
    };
  }

  // -------------------------------------------------------------------------
  // Commands
  // -------------------------------------------------------------------------

  create(player: { id: string; displayName: string }): Result<{ roomCode: string }> {
    this.leave(player.id);
    let code = newRoomCode();
    while (this.rooms.has(code)) code = newRoomCode();
    const room: Room = {
      code,
      hostId: player.id,
      status: 'lobby',
      seats: [],
      game: null,
      match: null,
      restored: false,
      timers: new Map(),
      lastActivity: this.now(),
    };
    this.rooms.set(code, room);
    this.addSeat(room, player);
    this.changed(room);
    return ok({ roomCode: code });
  }

  join(player: { id: string; displayName: string }, code: string): Result<{ roomCode: string }> {
    const room = this.rooms.get(code);
    if (!room) return fail('ROOM_NOT_FOUND', 'No room with that code');
    const existing = room.seats.find((s) => s.id === player.id && !s.left);
    if (existing) return ok({ roomCode: code }); // already here (e.g. a second tab)
    if (room.status !== 'lobby') return fail('ROOM_IN_PROGRESS', 'That match has already started');
    if (room.seats.length >= RULES.maxPlayers) return fail('ROOM_FULL', 'That room is full');

    this.leave(player.id);
    this.addSeat(room, player);
    this.changed(room);
    return ok({ roomCode: code });
  }

  leave(playerId: string): Result {
    const room = this.roomOf(playerId);
    if (!room) return fail('NOT_IN_ROOM', 'You are not in a room');
    this.clearTimer(room, playerId);
    this.playerRooms.delete(playerId);
    const events: GameEvent[] = [];

    if (room.status === 'lobby') {
      room.seats = room.seats.filter((s) => s.id !== playerId);
    } else {
      const seat = this.seat(room, playerId)!;
      seat.left = true;
      seat.ready = false;
      if (room.status === 'playing') {
        events.push(...this.applyToGame(room, { type: 'FORFEIT', playerId, reason: 'left' }));
      }
    }

    if (room.seats.every((s) => s.left)) {
      this.deleteRoom(room);
      return ok();
    }
    if (room.hostId === playerId) this.transferHost(room);
    this.changed(room, events);
    return ok();
  }

  pickHero(playerId: string, heroId: HeroId | null): Result {
    const found = this.lobbySeat(playerId);
    if (!found.ok) return found;
    const { room, seat } = found;
    if (heroId !== null && room.seats.some((s) => s.id !== playerId && s.heroId === heroId)) {
      return fail('HERO_TAKEN', 'Another player already picked that hero');
    }
    seat.heroId = heroId;
    seat.ready = false;
    this.changed(room);
    return ok();
  }

  setReady(playerId: string, ready: boolean): Result {
    const found = this.lobbySeat(playerId);
    if (!found.ok) return found;
    const { room, seat } = found;
    if (ready && seat.heroId === null) return fail('NO_HERO', 'Pick a hero first');
    seat.ready = ready;
    this.changed(room);
    return ok();
  }

  start(playerId: string): Result {
    const room = this.roomOf(playerId);
    if (!room) return fail('NOT_IN_ROOM', 'You are not in a room');
    if (room.hostId !== playerId) return fail('NOT_HOST', 'Only the host can start the match');
    if (room.status !== 'lobby') return fail('WRONG_PHASE', 'The match has already started');
    if (room.seats.length < RULES.minPlayers) {
      return fail('NOT_READY', `A match needs at least ${RULES.minPlayers} players`);
    }
    if (!room.seats.every((s) => s.ready && s.heroId !== null && s.connected)) {
      return fail('NOT_READY', 'Every player must pick a hero and be ready');
    }

    const seed = this.newSeed();
    const players = room.seats.map((s) => ({ id: s.id, heroId: s.heroId! }));
    const { state, events } = createGame({ seed, players }, this.options.catalog);
    const startedAt = new Date(this.now());
    room.game = state;
    room.status = 'playing';
    room.match = { id: randomUUID(), seed, startedAt, players, actions: [] };
    this.options.log?.started({
      id: room.match.id,
      roomCode: room.code,
      seed,
      rulesVersion: this.options.rulesVersion ?? 'unknown',
      startedAt,
      players: room.seats.map((s, seat) => ({
        seat,
        playerId: s.id,
        displayName: s.displayName,
        heroId: s.heroId!,
      })),
      setupEvents: events,
    });
    this.changed(room, events);
    return ok();
  }

  play(playerId: string, cardUid: string, choices?: PlayChoices): Result {
    const room = this.roomOf(playerId);
    if (!room) return fail('NOT_IN_ROOM', 'You are not in a room');
    if (room.status !== 'playing' || !room.game) {
      return fail('WRONG_PHASE', 'There is no match in progress');
    }
    const action: GameAction = {
      type: 'PLAY_CARD',
      playerId,
      cardUid,
      ...(choices ? { choices } : {}),
    };
    const result = applyAction(room.game, action, this.options.catalog);
    if (!result.ok) return { ok: false, error: result.error };
    this.changed(room, this.commit(room, action, result));
    return ok();
  }

  backToLobby(playerId: string): Result {
    const room = this.roomOf(playerId);
    if (!room) return fail('NOT_IN_ROOM', 'You are not in a room');
    if (room.hostId !== playerId) return fail('NOT_HOST', 'Only the host can do that');
    if (room.status !== 'finished') return fail('WRONG_PHASE', 'The match is not over yet');

    room.status = 'lobby';
    room.game = null;
    room.match = null;
    room.seats = room.seats.filter((s) => !s.left);
    for (const seat of room.seats) {
      seat.ready = false;
      if (!seat.connected) this.startTimer(room, seat.id);
    }
    this.changed(room);
    return ok();
  }

  /** Called by the gateway when a player's first socket connects or last one disconnects. */
  setConnected(playerId: string, connected: boolean): void {
    const room = this.roomOf(playerId);
    if (!room) return;
    const seat = this.seat(room, playerId);
    if (!seat || seat.connected === connected) return;
    seat.connected = connected;
    if (connected) {
      this.clearTimer(room, playerId);
      if (room.restored) {
        // First player back after a restart: now the others' forfeit clocks start.
        room.restored = false;
        for (const other of room.seats) {
          if (!other.connected && !other.left) this.startTimer(room, other.id);
        }
      }
    } else if (!room.restored) {
      this.startTimer(room, playerId);
    }
    this.changed(room);
  }

  /**
   * Rebuilds a match in progress from the match log after a restart, by replaying its
   * actions from the seed. Everyone starts disconnected; forfeit timers start once the
   * first player comes back. Returns why a match could not be restored, or null.
   */
  restore(saved: SavedMatch): string | null {
    if (this.rooms.has(saved.roomCode)) return 'room code already in use';
    const seats = [...saved.players].sort((a, b) => a.seat - b.seat);
    const setup = {
      seed: saved.seed,
      players: seats.map((p) => ({ id: p.playerId, heroId: p.heroId })),
    };
    let replay;
    try {
      replay = replayMatch(
        setup,
        saved.actions.map((a) => a.action),
        this.options.catalog,
      );
    } catch (error) {
      this.options.log?.abandoned(saved.id);
      return `does not replay: ${(error as Error).message}`;
    }
    const game = replay.final;
    const leftIds = new Set(
      saved.actions.flatMap((a) =>
        a.events.flatMap((e) =>
          e.type === 'PLAYER_KNOCKED_OUT' && e.reason === 'left' ? [e.playerId] : [],
        ),
      ),
    );
    const room: Room = {
      code: saved.roomCode,
      hostId: seats.find((p) => !leftIds.has(p.playerId))?.playerId ?? seats[0]!.playerId,
      status: game.status === 'finished' ? 'finished' : 'playing',
      seats: seats.map((p) => ({
        id: p.playerId,
        displayName: p.displayName,
        heroId: p.heroId,
        ready: true,
        connected: false,
        left: leftIds.has(p.playerId),
      })),
      game,
      match: {
        id: saved.id,
        seed: saved.seed,
        startedAt: saved.startedAt,
        players: setup.players,
        actions: saved.actions,
      },
      restored: true,
      timers: new Map(),
      lastActivity: this.now(),
    };
    if (game.status === 'finished') {
      // The final write was lost in the crash: record the end now; no room needed.
      this.logFinished(room);
      return null;
    }
    this.rooms.set(room.code, room);
    for (const seat of room.seats) if (!seat.left) this.playerRooms.set(seat.id, room.code);
    return null;
  }

  /** Deletes rooms where nobody has been connected for `idleMs`. Returns how many. */
  sweep(idleMs: number): number {
    const cutoff = this.now() - idleMs;
    let removed = 0;
    for (const room of [...this.rooms.values()]) {
      const anyoneHere = room.seats.some((s) => s.connected && !s.left);
      if (!anyoneHere && room.lastActivity < cutoff) {
        if (room.status === 'playing' && room.match) this.options.log?.abandoned(room.match.id);
        this.deleteRoom(room);
        removed++;
      }
    }
    return removed;
  }

  /** Stops all timers (server shutdown, tests). */
  dispose(): void {
    for (const room of this.rooms.values()) {
      for (const timer of room.timers.values()) clearTimeout(timer);
      room.timers.clear();
    }
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  private seat(room: Room, playerId: string): Seat | undefined {
    return room.seats.find((s) => s.id === playerId);
  }

  private lobbySeat(
    playerId: string,
  ):
    | { ok: true; room: Room; seat: Seat }
    | { ok: false; error: { code: ErrorCode; message: string } } {
    const room = this.roomOf(playerId);
    if (!room) return fail('NOT_IN_ROOM', 'You are not in a room');
    if (room.status !== 'lobby') return fail('WRONG_PHASE', 'The match has already started');
    return { ok: true, room, seat: this.seat(room, playerId)! };
  }

  private addSeat(room: Room, player: { id: string; displayName: string }): void {
    room.seats.push({
      id: player.id,
      displayName: player.displayName,
      heroId: null,
      ready: false,
      connected: true,
      left: false,
    });
    this.playerRooms.set(player.id, room.code);
  }

  private transferHost(room: Room): void {
    const candidates = room.seats.filter((s) => !s.left);
    const next = candidates.find((s) => s.connected) ?? candidates[0];
    if (next) room.hostId = next.id;
  }

  private applyToGame(room: Room, action: GameAction): GameEvent[] {
    if (!room.game) return [];
    const result = applyAction(room.game, action, this.options.catalog);
    // A forfeit can only fail if the player is already out; that is fine to ignore.
    return result.ok ? this.commit(room, action, result) : [];
  }

  private commit(
    room: Room,
    action: GameAction,
    result: Extract<ActionResult, { ok: true }>,
  ): GameEvent[] {
    room.game = result.state;
    if (room.match) {
      const entry: LoggedAction = {
        seq: room.match.actions.length + 1,
        at: new Date(this.now()),
        action,
        events: result.events,
      };
      room.match.actions.push(entry);
      this.options.log?.action(room.match.id, entry);
    }
    if (result.state.status === 'finished') {
      room.status = 'finished';
      for (const playerId of room.timers.keys()) this.clearTimer(room, playerId);
      this.logFinished(room);
    }
    return result.events;
  }

  private logFinished(room: Room): void {
    const { game, match } = room;
    if (!game || !match || game.winnerId === null || !this.options.log) return;
    const outcome = new Map<string, PlayerResult>();
    for (const { events } of match.actions) {
      for (const event of events) {
        if (event.type !== 'PLAYER_KNOCKED_OUT') continue;
        outcome.set(event.playerId, event.reason === 'damage' ? 'knocked_out' : event.reason);
      }
    }
    this.options.log.finished(match.id, {
      finishedAt: new Date(this.now()),
      winnerId: game.winnerId,
      turns: game.turnNumber,
      results: game.players.map((p) => ({
        playerId: p.id,
        result: p.id === game.winnerId ? 'won' : (outcome.get(p.id) ?? 'knocked_out'),
      })),
    });
  }

  private startTimer(room: Room, playerId: string): void {
    this.clearTimer(room, playerId);
    if (room.status === 'finished') return; // nothing to lose; sweep() cleans up
    const inGame = room.status === 'playing';
    const delay = inGame ? this.options.forfeitTimeoutMs : this.options.lobbyTimeoutMs;
    const timer = setTimeout(() => {
      room.timers.delete(playerId);
      if (this.rooms.get(room.code) !== room) return;
      if (room.status === 'playing') {
        const events = this.applyToGame(room, {
          type: 'FORFEIT',
          playerId,
          reason: 'disconnected',
        });
        this.changed(room, events);
      } else if (room.status === 'lobby') {
        this.leave(playerId);
        this.options.onRemoved?.(playerId, room);
      }
    }, delay);
    timer.unref?.();
    room.timers.set(playerId, timer);
  }

  private clearTimer(room: Room, playerId: string): void {
    const timer = room.timers.get(playerId);
    if (timer) clearTimeout(timer);
    room.timers.delete(playerId);
  }

  private deleteRoom(room: Room): void {
    for (const timer of room.timers.values()) clearTimeout(timer);
    room.timers.clear();
    for (const seat of room.seats) {
      if (this.playerRooms.get(seat.id) === room.code) this.playerRooms.delete(seat.id);
    }
    this.rooms.delete(room.code);
  }

  private changed(room: Room, events: GameEvent[] = []): void {
    room.lastActivity = this.now();
    this.options.onChange(room, events);
  }
}
