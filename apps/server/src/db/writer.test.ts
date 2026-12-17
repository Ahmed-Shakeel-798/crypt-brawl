import { describe, expect, it, vi } from 'vitest';
import type { Db } from './db.js';
import { BackgroundWriter } from './writer.js';

/** A fake database that records each transaction's writes and can be made to fail. */
function fakeDb() {
  const committed: string[][] = [];
  let failures = 0;
  let gate: Promise<void> = Promise.resolve();
  const db: Db = {
    query: async () => [],
    transaction: async (fn) => {
      await gate;
      const writes: string[] = [];
      const tx = { query: async (sql: string) => (writes.push(sql), []) } as unknown as Db;
      await fn(tx);
      if (failures > 0) {
        failures--;
        throw new Error('connection lost');
      }
      committed.push(writes);
      return undefined as never;
    },
    close: async () => {},
  };
  return {
    db,
    committed,
    failNext: (n: number) => (failures = n),
    /** Holds transactions until the returned function is called. */
    hold: () => {
      let release!: () => void;
      gate = new Promise((r) => (release = r));
      return () => release();
    },
  };
}

const log = { warn: vi.fn(), error: vi.fn() };
const write = (label: string) => async (tx: Db) => void (await tx.query(label));

describe('BackgroundWriter', () => {
  it('writes right away when nothing else is in flight', async () => {
    const f = fakeDb();
    const writer = new BackgroundWriter(f.db, log);
    writer.enqueue('m1', write('a1'));
    await writer.flush();
    expect(f.committed).toEqual([['a1']]);
    expect(writer.pending).toBe(0);
  });

  it('batches what queued up during a slow write into the next transaction, in order', async () => {
    const f = fakeDb();
    const release = f.hold();
    const writer = new BackgroundWriter(f.db, log);
    writer.enqueue('m1', write('a1')); // in flight, held
    writer.enqueue('m1', write('a2'));
    writer.enqueue('m1', write('a3'));
    release();
    await writer.flush();
    expect(f.committed).toEqual([['a1'], ['a2', 'a3']]);
  });

  it('keeps separate matches independent', async () => {
    const f = fakeDb();
    const writer = new BackgroundWriter(f.db, log);
    writer.enqueue('m1', write('m1-a1'));
    writer.enqueue('m2', write('m2-a1'));
    await writer.flush();
    expect(f.committed.flat().sort()).toEqual(['m1-a1', 'm2-a1']);
  });

  it('retries failed writes with growing delays, without losing or reordering them', async () => {
    const f = fakeDb();
    const delays: number[] = [];
    const writer = new BackgroundWriter(f.db, log, {
      baseDelayMs: 1_000,
      maxDelayMs: 4_000,
      sleep: async (ms) => void delays.push(ms),
    });
    f.failNext(4);
    writer.enqueue('m1', write('a1'));
    writer.enqueue('m1', write('a2'));
    await writer.flush();
    expect(delays).toEqual([1_000, 2_000, 4_000, 4_000]);
    expect(f.committed).toEqual([['a1', 'a2']]);
    expect(log.warn).toHaveBeenCalled();
  });

  it('gives up waiting at shutdown when the database stays down', async () => {
    const f = fakeDb();
    const writer = new BackgroundWriter(f.db, log, { baseDelayMs: 5, maxDelayMs: 5 });
    f.failNext(1_000_000);
    writer.enqueue('m1', write('a1'));
    expect(await writer.flush(50)).toBe(false);
    expect(writer.pending).toBe(1);
    writer.stop();
  });
});
