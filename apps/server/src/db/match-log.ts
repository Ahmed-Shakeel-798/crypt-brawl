import type { GameAction, GameEvent, HeroId, PlayerId } from '@crypt-brawl/engine';
import type { MatchFile, MatchFilePlayer } from '@crypt-brawl/shared';
import type { Db } from './db.js';
import type { BackgroundWriter } from './writer.js';

export type PlayerResult = NonNullable<MatchFilePlayer['result']>;

export interface LoggedAction {
  seq: number;
  at: Date;
  action: GameAction;
  events: GameEvent[];
}

export interface MatchStart {
  id: string;
  roomCode: string;
  seed: string;
  rulesVersion: string;
  startedAt: Date;
  players: Array<{ seat: number; playerId: PlayerId; displayName: string; heroId: HeroId }>;
  setupEvents: GameEvent[];
}

export interface MatchEnd {
  finishedAt: Date;
  winnerId: PlayerId;
  turns: number;
  results: Array<{ playerId: PlayerId; result: PlayerResult }>;
}

/** Where the room manager reports matches as they happen. */
export interface MatchLog {
  started(match: MatchStart): void;
  action(matchId: string, entry: LoggedAction): void;
  finished(matchId: string, end: MatchEnd): void;
  /** Nobody came back to a match in progress, and its room was cleaned up. */
  abandoned(matchId: string): void;
}

const iso = (d: Date) => d.toISOString();

/**
 * Appends matches to PostgreSQL through the background writer: one queue per match, so a
 * match's writes stay in order. Every write is idempotent, so retries are safe.
 */
export class PostgresMatchLog implements MatchLog {
  constructor(private readonly writer: BackgroundWriter) {}

  started(m: MatchStart): void {
    this.writer.enqueue(`match:${m.id}`, async (tx) => {
      await tx.query(
        `INSERT INTO matches (id, room_code, seed, rules_version, status, started_at, player_count)
         VALUES ($1, $2, $3, $4, 'playing', $5::timestamptz, $6)
         ON CONFLICT (id) DO NOTHING`,
        [m.id, m.roomCode, m.seed, m.rulesVersion, iso(m.startedAt), m.players.length],
      );
      for (const p of m.players) {
        await tx.query(
          `INSERT INTO match_players (match_id, seat, player_id, display_name, hero_id)
           VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
          [m.id, p.seat, p.playerId, p.displayName, p.heroId],
        );
      }
      await insertAction(tx, m.id, {
        seq: 0,
        at: m.startedAt,
        action: {
          type: 'START',
          players: m.players.map((p) => ({ id: p.playerId, heroId: p.heroId })),
        },
        events: m.setupEvents,
      });
    });
  }

  action(matchId: string, entry: LoggedAction): void {
    this.writer.enqueue(`match:${matchId}`, (tx) => insertAction(tx, matchId, entry));
  }

  finished(matchId: string, end: MatchEnd): void {
    this.writer.enqueue(`match:${matchId}`, async (tx) => {
      await tx.query(
        `UPDATE matches SET status = 'finished', finished_at = $2::timestamptz, winner_id = $3, turns = $4
         WHERE id = $1`,
        [matchId, iso(end.finishedAt), end.winnerId, end.turns],
      );
      for (const r of end.results) {
        await tx.query(
          'UPDATE match_players SET result = $3 WHERE match_id = $1 AND player_id = $2',
          [matchId, r.playerId, r.result],
        );
      }
    });
  }

  abandoned(matchId: string): void {
    this.writer.enqueue(`match:${matchId}`, async (tx) => {
      await tx.query(
        `UPDATE matches SET status = 'abandoned' WHERE id = $1 AND status = 'playing'`,
        [matchId],
      );
    });
  }
}

async function insertAction(
  tx: Db,
  matchId: string,
  entry: { seq: number; at: Date; action: unknown; events: GameEvent[] },
): Promise<void> {
  await tx.query(
    `INSERT INTO match_actions (match_id, seq, at, action, events)
     VALUES ($1, $2, $3::timestamptz, $4::jsonb, $5::jsonb)
     ON CONFLICT (match_id, seq) DO NOTHING`,
    [matchId, entry.seq, iso(entry.at), JSON.stringify(entry.action), JSON.stringify(entry.events)],
  );
}

// ---------------------------------------------------------------------------
// Reading matches back
// ---------------------------------------------------------------------------

type DateLike = Date | string;
const toIso = (d: DateLike | null) => (d === null ? null : new Date(d).toISOString());

/** Loads a match as a MatchFile (the same shape the replay tool exports). */
export async function loadMatch(db: Db, id: string): Promise<MatchFile | null> {
  const [row] = await db.query<{
    id: string;
    room_code: string;
    seed: string;
    rules_version: string | null;
    status: MatchFile['status'];
    started_at: DateLike;
    finished_at: DateLike | null;
    winner_id: string | null;
    turns: number | null;
  }>('SELECT * FROM matches WHERE id = $1', [id]);
  if (!row) return null;
  const players = await db.query<{
    seat: number;
    player_id: string;
    display_name: string;
    hero_id: HeroId;
    result: PlayerResult | null;
  }>('SELECT * FROM match_players WHERE match_id = $1 ORDER BY seat', [id]);
  const actions = await db.query<{
    seq: number;
    at: DateLike;
    action: GameAction;
    events: GameEvent[];
  }>('SELECT * FROM match_actions WHERE match_id = $1 ORDER BY seq', [id]);
  const [setup, ...rest] = actions;
  return {
    format: 'crypt-brawl-match',
    version: 1,
    id: row.id,
    rulesVersion: row.rules_version ?? 'unknown',
    status: row.status,
    roomCode: row.room_code,
    seed: row.seed,
    startedAt: toIso(row.started_at)!,
    finishedAt: toIso(row.finished_at),
    winnerId: row.winner_id,
    turns: row.turns,
    players: players.map((p) => ({
      seat: p.seat,
      playerId: p.player_id,
      displayName: p.display_name,
      heroId: p.hero_id,
      result: p.result,
    })),
    setupEvents: setup?.events ?? [],
    actions: rest.map((a) => ({
      seq: a.seq,
      at: toIso(a.at)!,
      action: a.action,
      events: a.events,
    })),
  };
}

/** Ids of matches still marked as in progress (to rebuild after a restart), oldest first. */
export async function liveMatchIds(db: Db): Promise<string[]> {
  const rows = await db.query<{ id: string }>(
    `SELECT id FROM matches WHERE status = 'playing' ORDER BY started_at`,
  );
  return rows.map((r) => r.id);
}

/** Most recently started match, for `replay --latest`. */
export async function latestMatchId(db: Db): Promise<string | null> {
  const [row] = await db.query<{ id: string }>(
    'SELECT id FROM matches ORDER BY started_at DESC LIMIT 1',
  );
  return row?.id ?? null;
}
