import { HERO_IDS, type GameEvent, type GameView, type HeroId } from '@crypt-brawl/engine';
import { z } from 'zod';

/** Bumped whenever the client/server message format changes incompatibly. */
export const PROTOCOL_VERSION = 2;

// ---------------------------------------------------------------------------
// Event names
// ---------------------------------------------------------------------------

/** Server → client events. */
export const ServerEvents = {
  hello: 'server:hello',
  roomState: 'room:state',
  gameState: 'game:state',
  gameEvents: 'game:events',
} as const;

/** Client → server commands. Every command takes a payload and an acknowledgement callback. */
export const ClientEvents = {
  createSession: 'session:create',
  resumeSession: 'session:resume',
  createRoom: 'room:create',
  joinRoom: 'room:join',
  leaveRoom: 'room:leave',
  pickHero: 'lobby:pick-hero',
  setReady: 'lobby:ready',
  startGame: 'game:start',
  playCard: 'game:play',
  backToLobby: 'room:back-to-lobby',
} as const;

// ---------------------------------------------------------------------------
// Client → server payloads (validated by the server with these schemas)
// ---------------------------------------------------------------------------

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;

const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`), 'Invalid room code');

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a name')
  .max(20, 'Names can be at most 20 characters')
  .regex(/^[^\p{C}]+$/u, 'Names cannot contain control characters');

const Empty = z.strictObject({});

export const CommandSchemas = {
  [ClientEvents.createSession]: z.strictObject({ displayName: DisplayNameSchema }),
  [ClientEvents.resumeSession]: z.strictObject({ token: z.string().min(1).max(200) }),
  [ClientEvents.createRoom]: Empty,
  [ClientEvents.joinRoom]: z.strictObject({ roomCode: RoomCodeSchema }),
  [ClientEvents.leaveRoom]: Empty,
  [ClientEvents.pickHero]: z.strictObject({ heroId: z.enum(HERO_IDS).nullable() }),
  [ClientEvents.setReady]: z.strictObject({ ready: z.boolean() }),
  [ClientEvents.startGame]: Empty,
  [ClientEvents.playCard]: z.strictObject({
    cardUid: z.string().min(1).max(50),
    choices: z
      .strictObject({
        target: z.string().max(50).optional(),
        hitTargets: z.array(z.string().max(50)).max(10).readonly().optional(),
        guardUid: z.string().max(50).optional(),
        discardUids: z.array(z.string().max(50)).max(10).readonly().optional(),
        recoverUid: z.string().max(50).optional(),
      })
      .optional(),
  }),
  [ClientEvents.backToLobby]: Empty,
} as const;

type Commands = typeof CommandSchemas;
export type CommandName = keyof Commands;
export type CommandPayload<C extends CommandName> = z.input<Commands[C]>;

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

export type ErrorCode =
  // Request problems
  | 'BAD_REQUEST'
  | 'RATE_LIMITED'
  | 'NO_SESSION'
  | 'SESSION_NOT_FOUND'
  // Rooms and lobby
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_IN_PROGRESS'
  | 'NOT_IN_ROOM'
  | 'NOT_HOST'
  | 'HERO_TAKEN'
  | 'NO_HERO'
  | 'NOT_READY'
  | 'WRONG_PHASE'
  | 'SERVER_ERROR'
  // From the rules engine
  | 'GAME_OVER'
  | 'UNKNOWN_PLAYER'
  | 'PLAYER_KNOCKED_OUT'
  | 'NOT_YOUR_TURN'
  | 'CARD_NOT_IN_HAND'
  | 'INVALID_CHOICE';

export interface ErrorInfo {
  code: ErrorCode;
  message: string;
}

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: ErrorInfo };

export interface SessionInfo {
  playerId: string;
  displayName: string;
}

export interface CommandResults {
  [ClientEvents.createSession]: { session: SessionInfo; token: string };
  [ClientEvents.resumeSession]: { session: SessionInfo; roomCode: string | null };
  [ClientEvents.createRoom]: { roomCode: string };
  [ClientEvents.joinRoom]: { roomCode: string };
  [ClientEvents.leaveRoom]: object;
  [ClientEvents.pickHero]: object;
  [ClientEvents.setReady]: object;
  [ClientEvents.startGame]: object;
  [ClientEvents.playCard]: object;
  [ClientEvents.backToLobby]: object;
}

// ---------------------------------------------------------------------------
// Server → client payloads
// ---------------------------------------------------------------------------

export const HelloPayloadSchema = z.object({
  protocolVersion: z.number().int().positive(),
});
export type HelloPayload = z.infer<typeof HelloPayloadSchema>;

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface SeatView {
  id: string;
  displayName: string;
  heroId: HeroId | null;
  ready: boolean;
  connected: boolean;
  /** Left during a match; the seat stays to show the result. */
  left: boolean;
}

/** Public room information, sent to everyone in the room. */
export interface RoomView {
  code: string;
  hostId: string;
  status: RoomStatus;
  /** Seat order. */
  seats: SeatView[];
}

export interface GameEventsPayload {
  events: GameEvent[];
}

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  protocolVersion: z.number().int().positive(),
  uptimeSeconds: z.number().nonnegative(),
  /** Whether finished matches are being stored. */
  database: z.enum(['ok', 'disabled', 'error']),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

// ---------------------------------------------------------------------------
// Typed Socket.IO event maps
// ---------------------------------------------------------------------------

export interface ServerToClientEvents {
  [ServerEvents.hello]: (payload: HelloPayload) => void;
  [ServerEvents.roomState]: (room: RoomView | null) => void;
  [ServerEvents.gameState]: (view: GameView) => void;
  [ServerEvents.gameEvents]: (payload: GameEventsPayload) => void;
}

export type ClientToServerEvents = {
  [C in CommandName]: (
    payload: CommandPayload<C>,
    ack: (result: Result<CommandResults[C]>) => void,
  ) => void;
};
