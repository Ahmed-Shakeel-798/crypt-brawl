import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { CATALOG, RULES_VERSION } from '@crypt-brawl/game-data';
import { PROTOCOL_VERSION, type HealthResponse } from '@crypt-brawl/shared';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import { Server as SocketServer } from 'socket.io';
import type { Config } from './config.js';
import { createPgDb, type Db } from './db/db.js';
import { liveMatchIds, loadMatch, PostgresMatchLog } from './db/match-log.js';
import { migrate } from './db/migrations.js';
import { loadSessions, PostgresSessionLog } from './db/session-log.js';
import { BackgroundWriter } from './db/writer.js';
import { attachGateway, type GameServer, type Gateway } from './gateway.js';
import { RoomManager } from './rooms.js';
import { SessionStore } from './sessions.js';

/** How long a normal shutdown waits for queued database writes. */
const SHUTDOWN_FLUSH_MS = 10_000;

export interface App {
  http: FastifyInstance;
  io: GameServer;
  gateway: Gateway;
  sessions: SessionStore;
  db: Db | null;
  /** Background database writes (null without a database). */
  writer: BackgroundWriter | null;
  /** Matches rebuilt from the log at startup. */
  restoredMatches: number;
}

export interface AppOverrides {
  /** Use this database instead of connecting to DATABASE_URL (tests). */
  db?: Db;
  /** Deterministic match seeds (tests). */
  newSeed?: () => string;
}

/** Rebuilds matches that were in progress when the server last stopped. */
async function restoreLiveMatches(
  db: Db,
  rooms: RoomManager,
  log: FastifyBaseLogger,
): Promise<number> {
  let restored = 0;
  for (const id of await liveMatchIds(db)) {
    const match = await loadMatch(db, id);
    if (!match) continue;
    if (match.rulesVersion !== RULES_VERSION) {
      log.warn(
        { matchId: id, rulesVersion: match.rulesVersion },
        'not restoring a match played under other rules',
      );
      await db.query(`UPDATE matches SET status = 'abandoned' WHERE id = $1`, [id]);
      continue;
    }
    const problem = rooms.restore({
      id: match.id,
      roomCode: match.roomCode,
      seed: match.seed,
      startedAt: new Date(match.startedAt),
      players: match.players,
      actions: match.actions.map((a) => ({ ...a, at: new Date(a.at) })),
    });
    if (problem) log.warn({ matchId: id, problem }, 'could not restore match');
    else restored++;
  }
  return restored;
}

/** Builds the HTTP + Socket.IO server without starting to listen. */
export async function buildApp(config: Config, overrides: AppOverrides = {}): Promise<App> {
  const http = Fastify({ logger: { level: config.LOG_LEVEL } });
  await http.register(cors, { origin: config.CORS_ORIGINS });

  // The match log and saved sessions (optional). Migrations run before players connect.
  const db =
    overrides.db ??
    (config.DATABASE_URL
      ? createPgDb(config.DATABASE_URL, {
          onIdleError: (err) => http.log.warn({ err }, 'idle database connection closed'),
        })
      : null);
  let writer: BackgroundWriter | null = null;
  const sessions = db
    ? new SessionStore(
        Date.now,
        new PostgresSessionLog((writer = new BackgroundWriter(db, http.log))),
      )
    : new SessionStore();
  if (db) {
    const applied = await migrate(db);
    if (applied.length) http.log.info({ applied }, 'database migrated');
    sessions.load(await loadSessions(db, config.SESSION_TTL_MS));
  } else {
    http.log.warn('DATABASE_URL is not set: matches and sessions are kept in memory only');
  }
  const matchLog = writer ? new PostgresMatchLog(writer) : undefined;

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

  // The web app, when this server also serves it (production: one service, one address).
  if (config.WEB_DIST) {
    const root = resolve(config.WEB_DIST);
    if (!existsSync(resolve(root, 'index.html'))) {
      throw new Error(`WEB_DIST has no index.html: ${root}`);
    }
    await http.register(fastifyStatic, {
      root,
      // Built files have content hashes in their names, so they can be cached for good;
      // index.html must always be fresh so new deploys are picked up.
      setHeaders: (reply, path) => {
        reply.header(
          'cache-control',
          path.endsWith('.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
        );
      },
    });
  }

  const io: GameServer = new SocketServer(http.server, {
    cors: { origin: config.CORS_ORIGINS },
    // Payloads are small; refuse anything large.
    maxHttpBufferSize: 16 * 1024,
  });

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
        rulesVersion: RULES_VERSION,
        ...(matchLog ? { log: matchLog } : {}),
        ...(overrides.newSeed ? { newSeed: overrides.newSeed } : {}),
      }),
  );

  const restoredMatches = db ? await restoreLiveMatches(db, gateway.rooms, http.log) : 0;
  if (restoredMatches) http.log.info({ restoredMatches }, 'restored matches in progress');

  http.addHook('onClose', async () => {
    gateway.close();
    await io.close();
    if (writer) {
      const saved = await writer.flush(SHUTDOWN_FLUSH_MS);
      if (!saved) {
        http.log.error({ unsaved: writer.pending }, 'shutting down with unsaved writes');
        writer.stop();
      }
    }
    if (db && !overrides.db) await db.close();
  });

  return { http, io, gateway, sessions, db, writer, restoredMatches };
}
