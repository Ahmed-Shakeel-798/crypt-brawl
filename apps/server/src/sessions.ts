import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { SessionInfo } from '@crypt-brawl/shared';
import type { SessionLog } from './db/session-log.js';

export interface Session extends SessionInfo {
  tokenHash: string;
  lastSeen: number;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** How often "last seen" is written to the database for an active player. */
const SEEN_WRITE_INTERVAL_MS = 10 * 60_000;

/**
 * Guest identities. The reconnect token is a 256-bit secret given to the client once;
 * only its SHA-256 hash is stored, so a leaked session table cannot be used to log in.
 * Lookups are in memory; with a SessionLog, changes are also saved so sessions survive
 * a restart (they are loaded back with load()).
 */
export class SessionStore {
  private readonly byTokenHash = new Map<string, Session>();
  private readonly byPlayerId = new Map<string, Session>();
  private readonly lastWritten = new Map<string, number>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly log?: SessionLog,
  ) {}

  /** Adds sessions loaded from the database. */
  load(sessions: Session[]): void {
    for (const session of sessions) {
      this.byTokenHash.set(session.tokenHash, session);
      this.byPlayerId.set(session.playerId, session);
      this.lastWritten.set(session.playerId, session.lastSeen);
    }
  }

  create(displayName: string): { session: Session; token: string } {
    const token = randomBytes(32).toString('base64url');
    const session: Session = {
      playerId: randomUUID(),
      displayName,
      tokenHash: hashToken(token),
      lastSeen: this.now(),
    };
    this.byTokenHash.set(session.tokenHash, session);
    this.byPlayerId.set(session.playerId, session);
    this.lastWritten.set(session.playerId, session.lastSeen);
    this.log?.saved(session);
    return { session, token };
  }

  resume(token: string): Session | undefined {
    const session = this.byTokenHash.get(hashToken(token));
    if (session) this.seen(session);
    return session;
  }

  get(playerId: string): Session | undefined {
    return this.byPlayerId.get(playerId);
  }

  touch(playerId: string): void {
    const session = this.byPlayerId.get(playerId);
    if (session) this.seen(session);
  }

  /** Deletes sessions unused for `ttlMs`, except those `keep` says are still in use. */
  sweep(ttlMs: number, keep: (playerId: string) => boolean): number {
    const cutoff = this.now() - ttlMs;
    const removed: string[] = [];
    for (const session of this.byPlayerId.values()) {
      if (session.lastSeen >= cutoff || keep(session.playerId)) continue;
      this.byPlayerId.delete(session.playerId);
      this.byTokenHash.delete(session.tokenHash);
      this.lastWritten.delete(session.playerId);
      removed.push(session.playerId);
    }
    this.log?.removed(removed);
    return removed.length;
  }

  get size(): number {
    return this.byPlayerId.size;
  }

  private seen(session: Session): void {
    session.lastSeen = this.now();
    const written = this.lastWritten.get(session.playerId) ?? 0;
    if (this.log && session.lastSeen - written >= SEEN_WRITE_INTERVAL_MS) {
      this.lastWritten.set(session.playerId, session.lastSeen);
      this.log.seen(session.playerId, session.lastSeen);
    }
  }
}
