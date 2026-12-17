import type { Db } from './db.js';

/** One write. It may run more than once (after a failed attempt), so it must be idempotent. */
export type WriteOp = (tx: Db) => Promise<void>;

export interface WriterLog {
  warn(obj: object, msg: string): void;
  error(obj: object, msg: string): void;
}

export interface WriterOptions {
  /** First retry delay; doubles after each failed attempt. */
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });

/**
 * Writes to the database in the background, so players never wait for it.
 *
 * Each key (one per match) has its own queue with at most one write in flight. Whatever
 * queued up while a write was running goes out together in the next one, in a single
 * transaction. Normally that is one action per write; if the database is slow or down the
 * writes simply get bigger. Failed writes are retried with a growing delay, in order.
 *
 * The queue lives in memory: a crash loses whatever was not written yet. A normal shutdown
 * calls flush() first.
 */
export class BackgroundWriter {
  private readonly queues = new Map<string, WriteOp[]>();
  private readonly running = new Map<string, Promise<void>>();
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private stopped = false;

  constructor(
    private readonly db: Db,
    private readonly log: WriterLog,
    options: WriterOptions = {},
  ) {
    this.baseDelayMs = options.baseDelayMs ?? 1_000;
    this.maxDelayMs = options.maxDelayMs ?? 30_000;
    this.sleep = options.sleep ?? defaultSleep;
  }

  enqueue(key: string, op: WriteOp): void {
    const queue = this.queues.get(key) ?? [];
    queue.push(op);
    this.queues.set(key, queue);
    if (!this.running.has(key) && !this.stopped) {
      const run = this.drain(key).finally(() => this.running.delete(key));
      this.running.set(key, run);
    }
  }

  /** Writes not yet in the database. */
  get pending(): number {
    let total = 0;
    for (const queue of this.queues.values()) total += queue.length;
    return total;
  }

  /**
   * Waits until every queued write is saved, or until `timeoutMs` passes (e.g. the database
   * is down at shutdown). Returns true if everything was saved.
   */
  async flush(timeoutMs = Infinity): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (this.running.size > 0) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      const all = Promise.all([...this.running.values()]).then(() => true);
      const timeout =
        remaining === Infinity
          ? all
          : new Promise<boolean>((resolve) => {
              const timer = setTimeout(() => resolve(false), remaining);
              timer.unref?.();
            });
      if (!(await Promise.race([all, timeout]))) break;
    }
    return this.pending === 0;
  }

  /** Stops retrying (after a flush that timed out at shutdown). */
  stop(): void {
    this.stopped = true;
  }

  private async drain(key: string): Promise<void> {
    let attempt = 0;
    for (;;) {
      const queue = this.queues.get(key);
      if (!queue || queue.length === 0) {
        this.queues.delete(key);
        return;
      }
      const batch = queue.slice();
      try {
        await this.db.transaction(async (tx) => {
          for (const op of batch) await op(tx);
        });
        queue.splice(0, batch.length);
        attempt = 0;
      } catch (error) {
        attempt++;
        const delay = Math.min(this.baseDelayMs * 2 ** (attempt - 1), this.maxDelayMs);
        this.log.warn(
          { err: error, key, attempt, pending: queue.length, retryInMs: delay },
          'database write failed; will retry',
        );
        if (this.stopped) {
          this.log.error({ key, lost: queue.length }, 'giving up on unsaved writes');
          return;
        }
        await this.sleep(delay);
      }
    }
  }
}
