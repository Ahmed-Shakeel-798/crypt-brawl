import cors from '@fastify/cors';
import { CATALOG } from '@crypt-brawl/game-data';
import { PROTOCOL_VERSION, type HealthResponse } from '@crypt-brawl/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { Server as SocketServer } from 'socket.io';
import type { Config } from './config.js';
import { createPgDb, type Db } from './db/db.js';
import { migrate } from './db/migrations.js';
import { PostgresRecorder, type MatchRecorder } from './db/recorder.js';
import { attachGateway, type GameServer, type Gateway } from './gateway.js';
import { RoomManager } from './rooms.js';
import { SessionStore } from './sessions.js';

export interface App {
  http: FastifyInstance;
  io: GameServer;
  gateway: Gateway;
  sessions: SessionStore;
  db: Db | null;
  recorder: MatchRecorder | null;
}

export interface AppOverrides {
  /** Use this database instead of connecting to DATABASE_URL (tests). */
  db?: Db;
  /** Deterministic match seeds (tests). */
  newSeed?: () => string;
}

/** Builds the HTTP + Socket.IO server without starting to listen. */
export async function buildApp(config: Config, overrides: AppOverrides = {}): Promise<App> {
  const http = Fastify({ logger: { level: config.LOG_LEVEL } });
  await http.register(cors, { origin: config.CORS_ORIGINS });

  // Match history (optional). Migrations run before the server accepts players.
  const db = overrides.db ?? (config.DATABASE_URL ? createPgDb(config.DATABASE_URL) : null);
  let recorder: MatchRecorder | null = null;
  if (db) {
    const applied = await migrate(db);
    if (applied.length) http.log.info({ applied }, 'database migrated');
    recorder = new PostgresRecorder(db, (err, match) =>
      http.log.error({ err, matchId: match.id }, 'could not save match'),
    );
  } else {
    http.log.warn('DATABASE_URL is not set: finished matches will not be stored');
  }

  http.get('/health', async (): Promise<HealthResponse> => {
    let database: HealthResponse['database'] = 'disabled';
    if (db) {
      try {
        await db.query('SELECT 1');
        database = 'ok';
      } catch {
        database = 'error';
      }
    }
    return {
      status: 'ok',
      protocolVersion: PROTOCOL_VERSION,
      uptimeSeconds: process.uptime(),
      database,
    };
  });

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
        onMatchFinished: (match) => recorder?.record(match),
        ...(overrides.newSeed ? { newSeed: overrides.newSeed } : {}),
      }),
  );

  http.addHook('onClose', async () => {
    gateway.close();
    await io.close();
    await recorder?.flush();
    if (db && !overrides.db) await db.close();
  });

  return { http, io, gateway, sessions, db, recorder };
}
