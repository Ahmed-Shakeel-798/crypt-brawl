import type { Db } from './db.js';

/**
 * Schema migrations, applied in order and recorded in `schema_migrations`.
 * Never edit a migration that has shipped; add a new one.
 */
export const MIGRATIONS: ReadonlyArray<{ id: string; sql: string }> = [
  {
    id: '001_match_history',
    sql: `
      CREATE TABLE matches (
        id            uuid PRIMARY KEY,
        room_code     text NOT NULL,
        -- The match's random seed. Secret during play; stored afterwards so a match can be
        -- replayed exactly from its seed and actions.
        seed          text NOT NULL,
        started_at    timestamptz NOT NULL,
        finished_at   timestamptz NOT NULL,
        winner_id     uuid NOT NULL,
        turns         integer NOT NULL,
        player_count  integer NOT NULL CHECK (player_count BETWEEN 2 AND 4)
      );
      CREATE INDEX matches_finished_at_idx ON matches (finished_at DESC);

      CREATE TABLE match_players (
        match_id      uuid NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
        seat          integer NOT NULL,
        player_id     uuid NOT NULL,
        display_name  text NOT NULL,
        hero_id       text NOT NULL,
        result        text NOT NULL CHECK (result IN ('won', 'knocked_out', 'left', 'disconnected')),
        PRIMARY KEY (match_id, seat)
      );
      CREATE INDEX match_players_player_idx ON match_players (player_id);

      -- Every action in order (seq 0 is the setup), with the events it produced.
      CREATE TABLE match_actions (
        match_id  uuid NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
        seq       integer NOT NULL,
        at        timestamptz NOT NULL,
        action    jsonb NOT NULL,
        events    jsonb NOT NULL,
        PRIMARY KEY (match_id, seq)
      );
    `,
  },
  {
    // Write each match as it is played (not only at the end), and keep guest sessions, so
    // matches in progress can be rebuilt after a restart.
    id: '002_live_match_log',
    sql: `
      ALTER TABLE matches ADD COLUMN status text NOT NULL DEFAULT 'finished'
        CHECK (status IN ('playing', 'finished', 'abandoned'));
      ALTER TABLE matches ADD COLUMN rules_version text;
      ALTER TABLE matches ALTER COLUMN finished_at DROP NOT NULL;
      ALTER TABLE matches ALTER COLUMN winner_id DROP NOT NULL;
      ALTER TABLE matches ALTER COLUMN turns DROP NOT NULL;
      ALTER TABLE match_players ALTER COLUMN result DROP NOT NULL;
      CREATE INDEX matches_playing_idx ON matches (started_at) WHERE status = 'playing';

      -- Only a hash of each reconnect token is stored, never the token.
      CREATE TABLE guest_sessions (
        player_id     uuid PRIMARY KEY,
        token_hash    text NOT NULL UNIQUE,
        display_name  text NOT NULL,
        last_seen     timestamptz NOT NULL
      );
      CREATE INDEX guest_sessions_last_seen_idx ON guest_sessions (last_seen);
    `,
  },
];

/** Applies any migrations not yet applied. Safe to run on every start. Returns the ids applied. */
export async function migrate(db: Db): Promise<string[]> {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const done = new Set(
    (await db.query<{ id: string }>('SELECT id FROM schema_migrations')).map((r) => r.id),
  );
  const applied: string[] = [];
  for (const migration of MIGRATIONS) {
    if (done.has(migration.id)) continue;
    await db.transaction(async (tx) => {
      // Serialise concurrent starts (two server instances) on the same database.
      await tx.query('LOCK TABLE schema_migrations IN EXCLUSIVE MODE');
      const already = await tx.query('SELECT 1 FROM schema_migrations WHERE id = $1', [
        migration.id,
      ]);
      if (already.length > 0) return;
      for (const statement of migration.sql
        .split(/;\s*\n/)
        .map((s) => s.trim())
        .filter(Boolean)) {
        await tx.query(statement);
      }
      await tx.query('INSERT INTO schema_migrations (id) VALUES ($1)', [migration.id]);
      applied.push(migration.id);
    });
  }
  return applied;
}
