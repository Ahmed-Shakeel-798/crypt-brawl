import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import {
  applyAction,
  createGame,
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
import type { MatchRecord, PlayerResult } from './db/recorder.js';

export type Seat = SeatView;

/** The match in progress, kept so it can be saved (and replayed) when it ends. */
export interface ActiveMatch {
  id: string;
  seed: string;
  startedAt: Date;
  actions: MatchRecord['actions'];
}

export interface Room {
  code: string;
  hostId: string;
  status: RoomStatus;
  seats: Seat[];
  game: GameState | null;
  match: ActiveMatch | null;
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
  /** Called once when a match ends, with everything needed to store and replay it. */
  onMatchFinished?: (match: MatchRecord) => void;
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
    room.match = {
      id: randomUUID(),
      seed,
      startedAt,
      actions: [{ seq: 0, at: startedAt, action: { type: 'START', players }, events }],
    };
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
    if (connected) this.clearTimer(room, playerId);
    else this.startTimer(room, playerId);
    this.changed(room);
  }

  /** Deletes rooms where nobody has been connected for `idleMs`. Returns how many. */
  sweep(idleMs: number): number {
    const cutoff = this.now() - idleMs;
    let removed = 0;
    for (const room of [...this.rooms.values()]) {
      const anyoneHere = room.seats.some((s) => s.connected && !s.left);
      if (!anyoneHere && room.lastActivity < cutoff) {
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
    room.match?.actions.push({
      seq: room.match.actions.length,
      at: new Date(this.now()),
      action,
      events: result.events,
    });
    if (result.state.status === 'finished') {
      room.status = 'finished';
      for (const playerId of room.timers.keys()) this.clearTimer(room, playerId);
      const record = this.matchRecord(room);
      if (record) this.options.onMatchFinished?.(record);
    }
    return result.events;
  }

  private matchRecord(room: Room): MatchRecord | null {
    const { game, match } = room;
    if (!game || !match || game.winnerId === null) return null;
    const outcome = new Map<string, PlayerResult>();
    for (const { events } of match.actions) {
      for (const event of events) {
        if (event.type !== 'PLAYER_KNOCKED_OUT') continue;
        outcome.set(event.playerId, event.reason === 'damage' ? 'knocked_out' : event.reason);
      }
    }
    return {
      id: match.id,
      roomCode: room.code,
      seed: match.seed,
      startedAt: match.startedAt,
      finishedAt: new Date(this.now()),
      winnerId: game.winnerId,
      turns: game.turnNumber,
      players: game.players.map((p, seat) => ({
        seat,
        playerId: p.id,
        displayName: this.seat(room, p.id)?.displayName ?? 'Player',
        heroId: p.heroId,
        result: p.id === game.winnerId ? 'won' : (outcome.get(p.id) ?? 'knocked_out'),
      })),
      actions: match.actions,
    };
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
