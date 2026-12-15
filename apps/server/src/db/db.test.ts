import { applyAction, createGame, type GameAction } from '@crypt-brawl/engine';
import { CATALOG } from '@crypt-brawl/game-data';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { playOut, startMatch, TestServer } from '../test-server.js';
import { createPgDb, type Db } from './db.js';
import { migrate, MIGRATIONS } from './migrations.js';
import { createPgliteDb } from './pglite.js';
import { loadMatch, saveMatch, type MatchRecord } from './recorder.js';

/**
 * Runs against in-process PostgreSQL (PGlite) always, and also against a real PostgreSQL
 * server when TEST_DATABASE_URL is set (CI does this).
 */
const backends: Array<[string, () => Promise<Db>]> = [['PGlite', createPgliteDb]];
if (process.env['TEST_DATABASE_URL']) {
  backends.push(['PostgreSQL', async () => createPgDb(process.env['TEST_DATABASE_URL']!)]);
}

const TABLES = ['match_actions', 'match_players', 'matches', 'schema_migrations'];

describe.each(backends)('match history on %s', (_name, connect) => {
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
          `INSERT INTO matches VALUES ('00000000-0000-0000-0000-000000000001','ABCDE','s',now(),now(),'00000000-0000-0000-0000-000000000002',1,2)`,
        );
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await db.query('SELECT * FROM matches')).toEqual([]);
  });

  it('records a real match played over sockets, and it replays exactly from its seed', async () => {
    const server = await TestServer.start({}, { db });
    try {
      const players = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => server.player(n)));
      const roomCode = await startMatch(players);
      await playOut(players);
      await server.app.recorder!.flush();

      const [row] = await db.query<{ id: string; room_code: string; player_count: number }>(
        'SELECT id, room_code, player_count FROM matches',
      );
      expect(row).toMatchObject({ room_code: roomCode, player_count: 3 });
      const match = (await loadMatch(db, row!.id))!;

      const winner = players[0]!.game!.winnerId;
      expect(match.winnerId).toBe(winner);
      expect(match.players.map((p) => p.displayName)).toEqual(['Ana', 'Ben', 'Cy']);
      expect(match.players.filter((p) => p.result === 'won').map((p) => p.playerId)).toEqual([
        winner,
      ]);
      expect(match.actions[0]!.action.type).toBe('START');
      expect(match.actions.map((a) => a.seq)).toEqual(match.actions.map((_, i) => i));

      // Replay: same seed + same actions = same events and same winner.
      const start = match.actions[0]!.action as Extract<
        MatchRecord['actions'][number]['action'],
        { type: 'START' }
      >;
      const created = createGame({ seed: match.seed, players: start.players }, CATALOG);
      expect(created.events).toEqual(match.actions[0]!.events);
      let state = created.state;
      for (const { action, events } of match.actions.slice(1)) {
        const result = applyAction(state, action as GameAction, CATALOG);
        if (!result.ok) throw new Error(result.error.message);
        expect(result.events).toEqual(events);
        state = result.state;
      }
      expect(state.winnerId).toBe(match.winnerId);
      expect(state.turnNumber).toBe(match.turns);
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
      await server.app.recorder!.flush();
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

  it('round-trips a record through save and load', async () => {
    const at = new Date('2026-12-15T12:00:00.000Z');
    const record: MatchRecord = {
      id: '11111111-1111-4111-8111-111111111111',
      roomCode: 'QWERT',
      seed: 'abc',
      startedAt: at,
      finishedAt: new Date(at.getTime() + 60_000),
      winnerId: '22222222-2222-4222-8222-222222222222',
      turns: 7,
      players: [
        {
          seat: 0,
          playerId: '22222222-2222-4222-8222-222222222222',
          displayName: 'Ana',
          heroId: 'ryn',
          result: 'won',
        },
        {
          seat: 1,
          playerId: '33333333-3333-4333-8333-333333333333',
          displayName: 'Ben',
          heroId: 'sella',
          result: 'disconnected',
        },
      ],
      actions: [{ seq: 0, at, action: { type: 'START', players: [] }, events: [] }],
    };
    await saveMatch(db, record);
    expect(await loadMatch(db, record.id)).toEqual(record);
    expect(await loadMatch(db, '44444444-4444-4444-8444-444444444444')).toBeNull();
  });
});

describe('when the database fails', () => {
  it('logs the failed save and the match still finishes normally', async () => {
    const db = await createPgliteDb();
    const server = await TestServer.start({}, { db });
    try {
      const errors: unknown[] = [];
      server.app.http.log.error = ((obj: unknown) =>
        errors.push(obj)) as typeof server.app.http.log.error;
      await db.query('DROP TABLE match_actions CASCADE'); // saving will now fail
      const players = await Promise.all(['Ana', 'Ben'].map((n) => server.player(n)));
      await startMatch(players);
      await playOut(players);
      await server.app.recorder!.flush();
      expect(players[0]!.room?.status).toBe('finished');
      expect(errors).toHaveLength(1);
      expect(await db.query('SELECT * FROM matches')).toEqual([]); // rolled back
    } finally {
      await server.close();
      await db.close();
    }
  });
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
