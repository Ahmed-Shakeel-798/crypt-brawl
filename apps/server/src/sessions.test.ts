import { describe, expect, it } from 'vitest';
import { SessionStore } from './sessions.js';

describe('SessionStore', () => {
  it('creates a session with a secret token and resumes it', () => {
    const store = new SessionStore();
    const { session, token } = store.create('Alice');
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(session.playerId).toMatch(/^[0-9a-f-]{36}$/);
    expect(store.resume(token)?.playerId).toBe(session.playerId);
    expect(store.get(session.playerId)?.displayName).toBe('Alice');
  });

  it('never stores the raw token', () => {
    const store = new SessionStore();
    const { session, token } = store.create('Alice');
    expect(JSON.stringify(session)).not.toContain(token);
  });

  it('rejects unknown tokens', () => {
    const store = new SessionStore();
    store.create('Alice');
    expect(store.resume('not-a-real-token')).toBeUndefined();
  });

  it('sweeps sessions unused for the TTL unless still in use', () => {
    const now = { t: 0 };
    const store = new SessionStore(() => now.t);
    const old = store.create('Old').session;
    const inRoom = store.create('InRoom').session;
    now.t = 1_000;
    const fresh = store.create('Fresh').session;
    now.t = 1_500;
    expect(store.sweep(1_000, (id) => id === inRoom.playerId)).toBe(1);
    expect(store.get(old.playerId)).toBeUndefined();
    expect(store.get(inRoom.playerId)).toBeDefined();
    expect(store.get(fresh.playerId)).toBeDefined();
  });
});
