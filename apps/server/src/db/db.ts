import pg from 'pg';

/** The little database API the server needs; implemented by node-postgres and (in tests) PGlite. */
export interface Db {
  query<R = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<R[]>;
  /** Runs `fn` in a transaction; rolls back if it throws. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Adapts a libpq-style connection string (as Neon and most hosts give it) for node-postgres:
 * - `sslmode=require` already means full certificate checking in node-postgres, but prints a
 *   deprecation warning on every start; `verify-full` is the same behaviour without it.
 * - `channel_binding=require` isn't read from the URL by node-postgres; it is an option.
 */
export function pgOptions(connectionString: string): pg.PoolConfig {
  const url = new URL(connectionString);
  const params = url.searchParams;
  const options: pg.PoolConfig = {};
  if (params.get('channel_binding') === 'require') options.enableChannelBinding = true;
  params.delete('channel_binding');
  const sslmode = params.get('sslmode');
  if (sslmode === 'require' || sslmode === 'verify-ca') params.set('sslmode', 'verify-full');
  return { ...options, connectionString: url.toString() };
}

export interface PgDbOptions {
  /** Errors on idle connections (e.g. the database paused); logged, never fatal. */
  onIdleError?: (error: Error) => void;
}

/** Connects to PostgreSQL with a connection pool. */
export function createPgDb(connectionString: string, options: PgDbOptions = {}): Db {
  const pool = new pg.Pool({
    ...pgOptions(connectionString),
    max: 5,
    // Close idle connections before a serverless database (Neon) pauses and drops them.
    idleTimeoutMillis: 30_000,
    // Allow time for a paused serverless database to wake up.
    connectionTimeoutMillis: 15_000,
  });
  // Without a listener, an error on an idle connection would crash the process.
  pool.on('error', (error) => options.onIdleError?.(error));

  const wrap = (client: pg.Pool | pg.PoolClient): Omit<Db, 'transaction' | 'close'> => ({
    async query<R>(sql: string, params: unknown[] = []) {
      const result = await client.query(sql, params);
      return result.rows as R[];
    },
  });

  return {
    ...wrap(pool),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const tx: Db = {
          ...wrap(client),
          transaction: () => Promise.reject(new Error('Nested transactions are not supported')),
          close: () => Promise.resolve(),
        };
        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
