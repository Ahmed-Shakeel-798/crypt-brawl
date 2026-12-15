import type { GameAction, GameEvent, HeroId, PlayerId } from '@crypt-brawl/engine';
import type { Db } from './db.js';

export type PlayerResult = 'won' | 'knocked_out' | 'left' | 'disconnected';

/** Seq 0 of every match: the setup that `createGame` received. */
export interface StartAction {
  type: 'START';
  players: Array<{ id: PlayerId; heroId: HeroId }>;
}

export interface MatchRecord {
  id: string;
  roomCode: string;
  seed: string;
  startedAt: Date;
  finishedAt: Date;
  winnerId: PlayerId;
  turns: number;
  players: Array<{
    seat: number;
    playerId: PlayerId;
    displayName: string;
    heroId: HeroId;
    result: PlayerResult;
  }>;
  actions: Array<{ seq: number; at: Date; action: GameAction | StartAction; events: GameEvent[] }>;
}

/** Saves finished matches. Saving happens after the match ends and never blocks play. */
export interface MatchRecorder {
  record(match: MatchRecord): void;
  /** Resolves when every save started so far has finished (shutdown, tests). */
  flush(): Promise<void>;
}

export class PostgresRecorder implements MatchRecorder {
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly db: Db,
    private readonly onError: (error: unknown, match: MatchRecord) => void,
  ) {}

  record(match: MatchRecord): void {
    const save = saveMatch(this.db, match)
      .catch((error: unknown) => this.onError(error, match))
      .finally(() => this.pending.delete(save));
    this.pending.add(save);
  }

  async flush(): Promise<void> {
    await Promise.all([...this.pending]);
  }
}

export async function saveMatch(db: Db, match: MatchRecord): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO matches (id, room_code, seed, started_at, finished_at, winner_id, turns, player_count)
       VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz, $6, $7, $8)`,
      [
        match.id,
        match.roomCode,
        match.seed,
        match.startedAt.toISOString(),
        match.finishedAt.toISOString(),
        match.winnerId,
        match.turns,
        match.players.length,
      ],
    );
    for (const p of match.players) {
      await tx.query(
        `INSERT INTO match_players (match_id, seat, player_id, display_name, hero_id, result)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [match.id, p.seat, p.playerId, p.displayName, p.heroId, p.result],
      );
    }
    for (const a of match.actions) {
      await tx.query(
        `INSERT INTO match_actions (match_id, seq, at, action, events)
         VALUES ($1, $2, $3::timestamptz, $4::jsonb, $5::jsonb)`,
        [match.id, a.seq, a.at.toISOString(), JSON.stringify(a.action), JSON.stringify(a.events)],
      );
    }
  });
}

/** Loads a saved match, e.g. to replay it. */
export async function loadMatch(db: Db, id: string): Promise<MatchRecord | null> {
  const [row] = await db.query<{
    id: string;
    room_code: string;
    seed: string;
    started_at: Date | string;
    finished_at: Date | string;
    winner_id: string;
    turns: number;
  }>('SELECT * FROM matches WHERE id = $1', [id]);
  if (!row) return null;
  const players = await db.query<{
    seat: number;
    player_id: string;
    display_name: string;
    hero_id: HeroId;
    result: PlayerResult;
  }>('SELECT * FROM match_players WHERE match_id = $1 ORDER BY seat', [id]);
  const actions = await db.query<{
    seq: number;
    at: Date | string;
    action: GameAction | StartAction;
    events: GameEvent[];
  }>('SELECT * FROM match_actions WHERE match_id = $1 ORDER BY seq', [id]);
  return {
    id: row.id,
    roomCode: row.room_code,
    seed: row.seed,
    startedAt: new Date(row.started_at),
    finishedAt: new Date(row.finished_at),
    winnerId: row.winner_id,
    turns: row.turns,
    players: players.map((p) => ({
      seat: p.seat,
      playerId: p.player_id,
      displayName: p.display_name,
      heroId: p.hero_id,
      result: p.result,
    })),
    actions: actions.map((a) => ({
      seq: a.seq,
      at: new Date(a.at),
      action: a.action,
      events: a.events,
    })),
  };
}
