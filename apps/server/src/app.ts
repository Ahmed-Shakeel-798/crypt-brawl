import cors from '@fastify/cors';
import {
  PROTOCOL_VERSION,
  ServerEvents,
  type ClientToServerEvents,
  type HealthResponse,
  type ServerToClientEvents,
} from '@crypt-brawl/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { Server as SocketServer } from 'socket.io';
import type { Config } from './config.js';

export type GameSocketServer = SocketServer<ClientToServerEvents, ServerToClientEvents>;

export interface App {
  http: FastifyInstance;
  io: GameSocketServer;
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

  const io: GameSocketServer = new SocketServer(http.server, {
    cors: { origin: config.CORS_ORIGINS },
  });

  io.on('connection', (socket) => {
    http.log.debug({ socketId: socket.id }, 'socket connected');
    socket.emit(ServerEvents.hello, { protocolVersion: PROTOCOL_VERSION });
    socket.on('disconnect', (reason) => {
      http.log.debug({ socketId: socket.id, reason }, 'socket disconnected');
    });
  });

  http.addHook('onClose', async () => {
    await io.close();
  });

  return { http, io };
}
