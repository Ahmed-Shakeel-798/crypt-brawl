import { replayMatch } from '@crypt-brawl/engine';
import { CATALOG, RULES_VERSION } from '@crypt-brawl/game-data';
import { ClientEvents } from '@crypt-brawl/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { playOut, startMatch, TestServer } from '../test-server.js';
import { createPgDb, pgOptions, type Db } from './db.js';
import { latestMatchId, loadMatch } from './match-log.js';
import { migrate, MIGRATIONS } from './migrations.js';
import { createPgliteDb } from './pglite.js';

/**
 * Runs against in-process PostgreSQL (PGlite) always, and also against a real PostgreSQL
 * server when TEST_DATABASE_URL is set (CI does this).
 */
const backends: Array<[string, () => Promise<Db>]> = [['PGlite', createPgliteDb]];
if (process.env['TEST_DATABASE_URL']) {
  backends.push(['PostgreSQL', async () => createPgDb(process.env['TEST_DATABASE_URL']!)]);
}

const TABLES = ['match_actions', 'match_players', 'matches', 'guest_sessions', 'schema_migrations'];

describe.each(backends)('match log on %s', (_name, connect) => {
  let db: Db;

  beforeAll(async () => {
    db = await connect();
    // Start from an empty schema (a shared CI database may have earlier runs in it).
    for (const table of TABLES) await db.query(`DROP TABLE IF EXISTS ${table} CASCADE`);
  });
  afterAll(async () => db.close());
  beforeEach(async () => {
    await migrate(db);
    await db.query('DELETE FROM matches');
    await db.query('DELETE FROM guest_sessions');
  });

  it('applies migrations once and is safe to run again', async () => {
    expect(await migrate(db)).toEqual([]);
    const rows = await db.query<{ id: string }>('SELECT id FROM schema_migrations ORDER BY id');
    expect(rows.map((r) => r.id)).toEqual(MIGRATIONS.map((m) => m.id));
  });

  it('rolls back a failed transaction', async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.query(
          `INSERT INTO matches (id, room_code, seed, started_at, player_count)
           VALUES ('00000000-0000-0000-0000-000000000001', 'ABCDE', 's', now(), 2)`,
        );
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await db.query('SELECT * FROM matches')).toEqual([]);
  });

  it('writes a match as it is played, and it replays exactly from its seed', async () => {
    const server = await TestServer.start({}, { db });
    try {
      const players = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => server.player(n)));
      const roomCode = await startMatch(players);

      // Mid-match: already in the database, marked as playing, actions so far included.
      await playOut(players, { stopAfter: 5 });
      await server.app.writer!.flush();
      const id = (await latestMatchId(db))!;
      const live = (await loadMatch(db, id))!;
      expect(live).toMatchObject({
        status: 'playing',
        roomCode,
        rulesVersion: RULES_VERSION,
        winnerId: null,
      });
      expect(live.actions.map((a) => a.seq)).toEqual([1, 2, 3, 4, 5]);
      expect(live.players.map((p) => [p.displayName, p.result])).toEqual([
        ['Ana', null],
        ['Ben', null],
        ['Cy', null],
      ]);

      await playOut(players);
      await server.app.writer!.flush();
      const match = (await loadMatch(db, id))!;
      const winner = players[0]!.game!.winnerId;
      expect(match).toMatchObject({ status: 'finished', winnerId: winner });
      expect(match.players.filter((p) => p.result === 'won').map((p) => p.playerId)).toEqual([
        winner,
      ]);

      // Replay: same seed + same actions = same events and same winner.
      const replay = replayMatch(
        {
          seed: match.seed,
          players: match.players.map((p) => ({ id: p.playerId, heroId: p.heroId })),
        },
        match.actions.map((a) => a.action),
        CATALOG,
      );
      expect(replay.start.events).toEqual(match.setupEvents);
      expect(replay.steps.map((s) => s.events)).toEqual(match.actions.map((a) => a.events));
      expect(replay.final.winnerId).toBe(match.winnerId);
      expect(replay.final.turnNumber).toBe(match.turns);
    } finally {
      await server.close();
    }
  });

  it('stores how each player went out', async () => {
    const server = await TestServer.start({ FORFEIT_TIMEOUT_MS: '100' }, { db });
    try {
      const [ana, ben, cy] = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => server.player(n)));
      await startMatch([ana!, ben!, cy!]);
      await cy!.ok('room:leave', {}); // left
      ben!.close(); // disconnected, forfeits after 100 ms
      await ana!.waitFor(() => ana!.game?.status === 'finished', 'finish');
      await server.app.writer!.flush();
      const rows = await db.query<{ display_name: string; result: string }>(
        'SELECT display_name, result FROM match_players ORDER BY seat',
      );
      expect(rows).toEqual([
        { display_name: 'Ana', result: 'won' },
        { display_name: 'Ben', result: 'disconnected' },
        { display_name: 'Cy', result: 'left' },
      ]);
    } finally {
      await server.close();
    }
  });

  it('a match in progress survives a server restart', async () => {
    const first = await TestServer.start({}, { db });
    const players = await Promise.all(['Ana', 'Ben'].map((n) => first.player(n)));
    const roomCode = await startMatch(players);
    // afterEach makes playOut wait until every client has seen each play.
    await playOut(players, { stopAfter: 4, afterEach: () => {} });
    const before = players.map((p) => p.game);
    const tokens = players.map((p) => p.token);
    await first.close(); // a normal shutdown writes everything first

    const second = await TestServer.start({}, { db });
    try {
      expect(second.app.restoredMatches).toBe(1);
      const back = await Promise.all(tokens.map(() => second.connect()));
      for (const [i, client] of back.entries()) {
        const resumed = await client.ok(ClientEvents.resumeSession, { token: tokens[i]! });
        expect(resumed.roomCode).toBe(roomCode);
        client.playerId = resumed.session.playerId;
        await client.waitFor(() => client.game !== null, 'game after restart');
        expect(client.game).toEqual(before[i]); // same hands, HP, turn, plays left
      }
      await playOut(back);
      await second.app.writer!.flush();
      const match = (await loadMatch(db, (await latestMatchId(db))!))!;
      expect(match.status).toBe('finished');
    } finally {
      await second.close();
    }
  });

  it('keeps sessions across a restart, storing only token hashes', async () => {
    const first = await TestServer.start({}, { db });
    const ana = await first.player('Ana');
    await first.close();
    const rows = await db.query<{ token_hash: string }>('SELECT token_hash FROM guest_sessions');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.token_hash).not.toContain(ana.token);

    const second = await TestServer.start({}, { db });
    try {
      const client = await second.connect();
      const resumed = await client.ok(ClientEvents.resumeSession, { token: ana.token });
      expect(resumed.session).toEqual({ playerId: ana.playerId, displayName: 'Ana' });
    } finally {
      await second.close();
    }
  });

  it('does not restore a match played under different rules', async () => {
    const first = await TestServer.start({}, { db });
    const players = await Promise.all(['Ana', 'Ben'].map((n) => first.player(n)));
    await startMatch(players);
    await first.close();
    await db.query(`UPDATE matches SET rules_version = 'engine-0+cards-v1'`);

    const second = await TestServer.start({}, { db });
    try {
      expect(second.app.restoredMatches).toBe(0);
      const [row] = await db.query<{ status: string }>('SELECT status FROM matches');
      expect(row!.status).toBe('abandoned');
    } finally {
      await second.close();
    }
  });
});

describe('when the database fails', () => {
  it('keeps retrying in the background and the match still finishes normally', async () => {
    const db = await createPgliteDb();
    const server = await TestServer.start({}, { db });
    try {
      await db.query('ALTER TABLE match_actions RENAME TO match_actions_gone'); // writes now fail
      const warnings: unknown[] = [];
      server.app.http.log.warn = ((obj: unknown) =>
        warnings.push(obj)) as typeof server.app.http.log.warn;
      const players = await Promise.all(['Ana', 'Ben'].map((n) => server.player(n)));
      await startMatch(players);
      await playOut(players);
      expect(players[0]!.room?.status).toBe('finished');
      expect(server.app.writer!.pending).toBeGreaterThan(0);
      expect(warnings.length).toBeGreaterThan(0);

      // The database comes back: everything queued is written, in order.
      await db.query('ALTER TABLE match_actions_gone RENAME TO match_actions');
      await server.app.writer!.flush(15_000);
      const match = (await loadMatch(db, (await latestMatchId(db))!))!;
      expect(match.status).toBe('finished');
      expect(match.actions.map((a) => a.seq)).toEqual(match.actions.map((_, i) => i + 1));
    } finally {
      await server.close();
      await db.close();
    }
  }, 30_000);
});

it('reports the database in /health', async () => {
  const db = await createPgliteDb();
  const withDb = await TestServer.start({}, { db });
  const without = await TestServer.start();
  try {
    expect((await withDb.app.http.inject('/health')).json()).toMatchObject({ database: 'ok' });
    expect((await without.app.http.inject('/health')).json()).toMatchObject({
      database: 'disabled',
    });
  } finally {
    await withDb.close();
    await without.close();
    await db.close();
  }
});

describe('connection strings', () => {
  it('adapts a Neon-style URL for node-postgres', () => {
    const options = pgOptions(
      'postgresql://user:pw@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require',
    );
    expect(options.enableChannelBinding).toBe(true);
    expect(options.connectionString).toBe(
      'postgresql://user:pw@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full',
    );
  });

  it('leaves a plain local URL alone', () => {
    expect(pgOptions('postgres://crypt:crypt@localhost:5432/crypt')).toEqual({
      connectionString: 'postgres://crypt:crypt@localhost:5432/crypt',
    });
  });
});
