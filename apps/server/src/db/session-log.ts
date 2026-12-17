import type { Session } from '../sessions.js';
import type { Db } from './db.js';
import type { BackgroundWriter } from './writer.js';

/** Where the session store reports changes, so sessions survive a restart. */
export interface SessionLog {
  saved(session: Session): void;
  seen(playerId: string, at: number): void;
  removed(playerIds: string[]): void;
}

const KEY = 'sessions';

export class PostgresSessionLog implements SessionLog {
  constructor(private readonly writer: BackgroundWriter) {}

  saved(s: Session): void {
    this.writer.enqueue(KEY, async (tx) => {
      await tx.query(
        `INSERT INTO guest_sessions (player_id, token_hash, display_name, last_seen)
         VALUES ($1, $2, $3, $4::timestamptz)
         ON CONFLICT (player_id) DO UPDATE SET last_seen = EXCLUDED.last_seen`,
        [s.playerId, s.tokenHash, s.displayName, new Date(s.lastSeen).toISOString()],
      );
    });
  }

  seen(playerId: string, at: number): void {
    this.writer.enqueue(KEY, async (tx) => {
      await tx.query(
        `UPDATE guest_sessions SET last_seen = GREATEST(last_seen, $2::timestamptz) WHERE player_id = $1`,
        [playerId, new Date(at).toISOString()],
      );
    });
  }

  removed(playerIds: string[]): void {
    if (playerIds.length === 0) return;
    this.writer.enqueue(KEY, async (tx) => {
      await tx.query('DELETE FROM guest_sessions WHERE player_id = ANY($1::uuid[])', [playerIds]);
    });
  }
}

/** Sessions used within `ttlMs`, to load into memory at startup. */
export async function loadSessions(db: Db, ttlMs: number, now = Date.now()): Promise<Session[]> {
  const rows = await db.query<{
    player_id: string;
    token_hash: string;
    display_name: string;
    last_seen: Date | string;
  }>('SELECT * FROM guest_sessions WHERE last_seen >= $1::timestamptz', [
    new Date(now - ttlMs).toISOString(),
  ]);
  return rows.map((r) => ({
    playerId: r.player_id,
    tokenHash: r.token_hash,
    displayName: r.display_name,
    lastSeen: new Date(r.last_seen).getTime(),
  }));
}
