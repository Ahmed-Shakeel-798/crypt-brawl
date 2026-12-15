import { viewFor, type GameEvent, type PlayChoices } from '@crypt-brawl/engine';
import {
  ClientEvents,
  CommandSchemas,
  PROTOCOL_VERSION,
  ServerEvents,
  type ClientToServerEvents,
  type CommandName,
  type CommandResults,
  type ErrorCode,
  type Result,
  type ServerToClientEvents,
} from '@crypt-brawl/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { Server, Socket } from 'socket.io';
import type { z } from 'zod';
import type { Config } from './config.js';
import { TokenBucket } from './rate-limit.js';
import { RoomManager, type Room } from './rooms.js';
import type { SessionStore } from './sessions.js';

interface SocketData {
  playerId?: string;
}

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents, object, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, object, SocketData>;

const playerChannel = (playerId: string) => `player:${playerId}`;
const roomChannel = (code: string) => `room:${code}`;

const fail = (code: ErrorCode, message: string): Result<never> => ({
  ok: false,
  error: { code, message },
});

/** Strips `undefined` values so Zod output fits PlayChoices under exactOptionalPropertyTypes. */
function toChoices(choices: Record<string, unknown> | undefined): PlayChoices | undefined {
  if (!choices) return undefined;
  return Object.fromEntries(
    Object.entries(choices).filter(([, v]) => v !== undefined),
  ) as PlayChoices;
}

export interface Gateway {
  rooms: RoomManager;
  /** Number of open sockets per player. */
  connections: Map<string, Set<string>>;
  close(): void;
}

/** Wires Socket.IO commands to the session store and room manager. */
export function attachGateway(
  io: GameServer,
  sessions: SessionStore,
  config: Config,
  log: FastifyBaseLogger,
  roomsFactory: (onChange: (room: Room, events: GameEvent[]) => void) => RoomManager,
): Gateway {
  const connections = new Map<string, Set<string>>();

  const broadcast = (room: Room, events: GameEvent[]) => {
    io.to(roomChannel(room.code)).emit(ServerEvents.roomState, RoomManager.view(room));
    if (events.length > 0) io.to(roomChannel(room.code)).emit(ServerEvents.gameEvents, { events });
    if (room.game) {
      for (const seat of room.seats) {
        if (seat.left) continue;
        io.to(playerChannel(seat.id)).emit(ServerEvents.gameState, viewFor(room.game, seat.id));
      }
    }
  };

  const rooms = roomsFactory(broadcast);

  /** Sends the full current picture to one socket (after connecting or resuming). */
  const sync = (socket: GameSocket, playerId: string) => {
    const room = rooms.roomOf(playerId);
    if (!room) {
      socket.emit(ServerEvents.roomState, null);
      return;
    }
    void socket.join(roomChannel(room.code));
    socket.emit(ServerEvents.roomState, RoomManager.view(room));
    if (room.game) socket.emit(ServerEvents.gameState, viewFor(room.game, playerId));
  };

  /**
   * Moves all of a player's sockets into (or out of) a room's broadcast channel. The room's
   * own broadcast went out before they joined the channel, so send them the state directly.
   */
  const followRoom = (playerId: string, before: string | undefined) => {
    const room = rooms.roomOf(playerId);
    const after = room?.code;
    if (before === after) return;
    if (before) io.in(playerChannel(playerId)).socketsLeave(roomChannel(before));
    if (!room) {
      io.to(playerChannel(playerId)).emit(ServerEvents.roomState, null);
      return;
    }
    io.in(playerChannel(playerId)).socketsJoin(roomChannel(room.code));
    io.to(playerChannel(playerId)).emit(ServerEvents.roomState, RoomManager.view(room));
    if (room.game) {
      io.to(playerChannel(playerId)).emit(ServerEvents.gameState, viewFor(room.game, playerId));
    }
  };

  const bind = (socket: GameSocket, playerId: string) => {
    unbind(socket);
    socket.data.playerId = playerId;
    void socket.join(playerChannel(playerId));
    const sockets = connections.get(playerId) ?? new Set<string>();
    sockets.add(socket.id);
    connections.set(playerId, sockets);
    if (sockets.size === 1) rooms.setConnected(playerId, true);
    sync(socket, playerId);
  };

  const unbind = (socket: GameSocket) => {
    const playerId = socket.data.playerId;
    if (!playerId) return;
    delete socket.data.playerId;
    void socket.leave(playerChannel(playerId));
    const room = rooms.roomOf(playerId);
    if (room) void socket.leave(roomChannel(room.code));
    const sockets = connections.get(playerId);
    sockets?.delete(socket.id);
    if (sockets && sockets.size === 0) {
      connections.delete(playerId);
      rooms.setConnected(playerId, false);
    }
  };

  io.on('connection', (socket) => {
    socket.emit(ServerEvents.hello, { protocolVersion: PROTOCOL_VERSION });
    const limiter = new TokenBucket(config.RATE_LIMIT_PER_SECOND, config.RATE_LIMIT_BURST);

    /** Registers a command: rate limit → schema check → handler → acknowledgement. */
    function command<C extends CommandName>(
      name: C,
      handler: (
        payload: z.output<(typeof CommandSchemas)[C]>,
        playerId: string | undefined,
      ) => Result<CommandResults[C]>,
    ) {
      socket.on(
        name as never,
        ((payload: unknown, ack: unknown) => {
          if (typeof ack !== 'function') return;
          const reply = ack as (result: Result<CommandResults[C]>) => void;
          if (!limiter.take()) return reply(fail('RATE_LIMITED', 'Slow down'));
          const parsed = CommandSchemas[name].safeParse(payload ?? {});
          if (!parsed.success) {
            return reply(fail('BAD_REQUEST', parsed.error.issues[0]?.message ?? 'Invalid request'));
          }
          try {
            reply(
              handler(parsed.data as z.output<(typeof CommandSchemas)[C]>, socket.data.playerId),
            );
          } catch (error) {
            log.error({ err: error, command: name }, 'command failed');
            reply(fail('SERVER_ERROR', 'Something went wrong'));
          }
        }) as never,
      );
    }

    /** Commands that need a session. */
    function playerCommand<C extends CommandName>(
      name: C,
      handler: (
        payload: z.output<(typeof CommandSchemas)[C]>,
        playerId: string,
      ) => Result<CommandResults[C]>,
    ) {
      command(name, (payload, playerId) => {
        if (!playerId) return fail('NO_SESSION', 'Create or resume a session first');
        sessions.touch(playerId);
        const before = rooms.roomOf(playerId)?.code;
        const result = handler(payload, playerId);
        followRoom(playerId, before);
        return result;
      });
    }

    command(ClientEvents.createSession, ({ displayName }) => {
      const { session, token } = sessions.create(displayName);
      bind(socket, session.playerId);
      return { ok: true, session: { playerId: session.playerId, displayName }, token };
    });

    command(ClientEvents.resumeSession, ({ token }) => {
      const session = sessions.resume(token);
      if (!session) return fail('SESSION_NOT_FOUND', 'That session has expired');
      bind(socket, session.playerId);
      return {
        ok: true,
        session: { playerId: session.playerId, displayName: session.displayName },
        roomCode: rooms.roomOf(session.playerId)?.code ?? null,
      };
    });

    const player = (playerId: string) => ({
      id: playerId,
      displayName: sessions.get(playerId)?.displayName ?? 'Player',
    });

    playerCommand(ClientEvents.createRoom, (_payload, playerId) => rooms.create(player(playerId)));
    playerCommand(ClientEvents.joinRoom, ({ roomCode }, playerId) =>
      rooms.join(player(playerId), roomCode),
    );
    playerCommand(ClientEvents.leaveRoom, (_payload, playerId) => rooms.leave(playerId));
    playerCommand(ClientEvents.pickHero, ({ heroId }, playerId) =>
      rooms.pickHero(playerId, heroId),
    );
    playerCommand(ClientEvents.setReady, ({ ready }, playerId) => rooms.setReady(playerId, ready));
    playerCommand(ClientEvents.startGame, (_payload, playerId) => rooms.start(playerId));
    playerCommand(ClientEvents.playCard, ({ cardUid, choices }, playerId) =>
      rooms.play(playerId, cardUid, toChoices(choices)),
    );
    playerCommand(ClientEvents.backToLobby, (_payload, playerId) => rooms.backToLobby(playerId));

    socket.on('disconnect', () => unbind(socket));
  });

  const sweeper = setInterval(() => {
    const roomsRemoved = rooms.sweep(config.ROOM_IDLE_MS);
    const sessionsRemoved = sessions.sweep(
      config.SESSION_TTL_MS,
      (id) => connections.has(id) || rooms.roomOf(id) !== undefined,
    );
    if (roomsRemoved || sessionsRemoved) log.info({ roomsRemoved, sessionsRemoved }, 'swept');
  }, config.SWEEP_INTERVAL_MS);
  sweeper.unref();

  return {
    rooms,
    connections,
    close() {
      clearInterval(sweeper);
      rooms.dispose();
    },
  };
}
