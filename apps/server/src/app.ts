import cors from '@fastify/cors';
import { CATALOG } from '@crypt-brawl/game-data';
import { PROTOCOL_VERSION, type HealthResponse } from '@crypt-brawl/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { Server as SocketServer } from 'socket.io';
import type { Config } from './config.js';
import { attachGateway, type GameServer, type Gateway } from './gateway.js';
import { RoomManager } from './rooms.js';
import { SessionStore } from './sessions.js';

export interface App {
  http: FastifyInstance;
  io: GameServer;
  gateway: Gateway;
  sessions: SessionStore;
}

/** Builds the HTTP + Socket.IO server without starting to listen. */
export async function buildApp(config: Config): Promise<App> {
  const http = Fastify({ logger: { level: config.LOG_LEVEL } });
  await http.register(cors, { origin: config.CORS_ORIGINS });

  http.get('/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    protocolVersion: PROTOCOL_VERSION,
    uptimeSeconds: process.uptime(),
  }));

  const io: GameServer = new SocketServer(http.server, {
    cors: { origin: config.CORS_ORIGINS },
    // Payloads are small; refuse anything large.
    maxHttpBufferSize: 16 * 1024,
  });

  const sessions = new SessionStore();
  const gateway = attachGateway(
    io,
    sessions,
    config,
    http.log,
    (onChange) =>
      new RoomManager({
        catalog: CATALOG,
        forfeitTimeoutMs: config.FORFEIT_TIMEOUT_MS,
        lobbyTimeoutMs: config.LOBBY_TIMEOUT_MS,
        onChange,
      }),
  );

  http.addHook('onClose', async () => {
    gateway.close();
    await io.close();
  });

  return { http, io, gateway, sessions };
}
