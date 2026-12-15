import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { SessionInfo } from '@crypt-brawl/shared';

export interface Session extends SessionInfo {
  tokenHash: string;
  lastSeen: number;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Guest identities. The reconnect token is a 256-bit secret given to the client once;
 * only its SHA-256 hash is stored, so a leaked session table cannot be used to log in.
 */
export class SessionStore {
  private readonly byTokenHash = new Map<string, Session>();
  private readonly byPlayerId = new Map<string, Session>();

  constructor(private readonly now: () => number = Date.now) {}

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
    return { session, token };
  }

  resume(token: string): Session | undefined {
    const session = this.byTokenHash.get(hashToken(token));
    if (session) session.lastSeen = this.now();
    return session;
  }

  get(playerId: string): Session | undefined {
    return this.byPlayerId.get(playerId);
  }

  touch(playerId: string): void {
    const session = this.byPlayerId.get(playerId);
    if (session) session.lastSeen = this.now();
  }

  /** Deletes sessions unused for `ttlMs`, except those `keep` says are still in use. */
  sweep(ttlMs: number, keep: (playerId: string) => boolean): number {
    const cutoff = this.now() - ttlMs;
    let removed = 0;
    for (const session of this.byPlayerId.values()) {
      if (session.lastSeen >= cutoff || keep(session.playerId)) continue;
      this.byPlayerId.delete(session.playerId);
      this.byTokenHash.delete(session.tokenHash);
      removed++;
    }
    return removed;
  }

  get size(): number {
    return this.byPlayerId.size;
  }
}
