/** In-process PostgreSQL (PGlite) behind the Db interface. Used by tests only. */
import { PGlite } from '@electric-sql/pglite';
import type { Db } from './db.js';

export async function createPgliteDb(): Promise<Db> {
  const pg = new PGlite();
  await pg.waitReady;
  const wrap = (q: Pick<PGlite, 'query'>): Pick<Db, 'query'> => ({
    async query<R>(sql: string, params: unknown[] = []) {
      return (await q.query<R>(sql, params)).rows;
    },
  });
  return {
    ...wrap(pg),
    transaction: (fn) =>
      pg.transaction((tx) =>
        fn({
          ...wrap(tx),
          transaction: () => Promise.reject(new Error('Nested transactions are not supported')),
          close: () => Promise.resolve(),
        }),
      ),
    close: () => pg.close(),
  };
}
