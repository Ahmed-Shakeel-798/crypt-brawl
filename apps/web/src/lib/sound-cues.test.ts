import type { GameEvent } from '@crypt-brawl/engine';
import { describe, expect, it } from 'vitest';
import { cuesFor } from './sound-cues.js';

const card = (uid: string, cardId = 'brakka.hammer-blow') => ({ uid, cardId });
const sounds = (events: GameEvent[], me: string | null = 'me') =>
  cuesFor(events, me).map((c) => c.sound);

describe('cuesFor', () => {
  it('plays a card, then its effects, in order and spaced out', () => {
    const cues = cuesFor(
      [
        { type: 'CARD_PLAYED', playerId: 'me', card: card('a') },
        { type: 'DAMAGE_DEALT', sourceId: 'me', targetId: 'ben', amount: 2, hp: 5 },
        { type: 'PLAYS_GRANTED', playerId: 'me', count: 1, playsRemaining: 1 },
      ],
      'me',
    );
    expect(cues.map((c) => c.sound)).toEqual(['play', 'hit', 'surge']);
    expect(cues.map((c) => c.delayMs)).toEqual([0, 110, 220]);
  });

  it('sounds different when you are the one hit', () => {
    const hit: GameEvent = {
      type: 'DAMAGE_DEALT',
      sourceId: 'ben',
      targetId: 'me',
      amount: 2,
      hp: 3,
    };
    expect(sounds([hit], 'me')).toEqual(['hurt']);
    expect(sounds([hit], 'ana')).toEqual(['hit']);
  });

  it('clangs on a guard that holds and only shatters one that breaks', () => {
    expect(
      sounds([
        { type: 'GUARD_DAMAGED', ownerId: 'ben', guardUid: 'g1', amount: 1, durability: 1 },
        { type: 'GUARD_DAMAGED', ownerId: 'ben', guardUid: 'g2', amount: 2, durability: 0 },
        { type: 'GUARD_DESTROYED', ownerId: 'ben', card: card('g2') },
      ]),
    ).toEqual(['clang', 'shatter']);
  });

  it('rings for your turn only, after a pause', () => {
    const turn = (playerId: string): GameEvent => ({
      type: 'TURN_STARTED',
      playerId,
      turnNumber: 3,
    });
    expect(sounds([turn('ben')])).toEqual([]);
    const cues = cuesFor([{ type: 'HEALED', playerId: 'ben', amount: 1, hp: 6 }, turn('me')], 'me');
    expect(cues).toEqual([
      { sound: 'heal', delayMs: 0 },
      { sound: 'yourTurn', delayMs: 410 },
    ]);
  });

  it('keeps routine draws silent but sounds card effects that draw', () => {
    const draw = (reason: 'setup' | 'turn' | 'effect' | 'refill'): GameEvent => ({
      type: 'CARDS_DRAWN',
      playerId: 'me',
      count: 1,
      reason,
    });
    expect(sounds([draw('setup'), draw('turn'), draw('refill')])).toEqual([]);
    expect(sounds([draw('effect')])).toEqual(['draw']);
  });

  it('ends with a fanfare for the winner and a lament for everyone else', () => {
    const end: GameEvent[] = [
      { type: 'PLAYER_KNOCKED_OUT', playerId: 'ben', reason: 'damage' },
      { type: 'GAME_FINISHED', winnerId: 'me' },
    ];
    expect(sounds(end, 'me')).toEqual(['knockout', 'victory']);
    expect(sounds(end, 'ben')).toEqual(['knockout', 'defeat']);
  });

  it('caps repeats and long batches but never drops the result', () => {
    const hits: GameEvent[] = ['a', 'b', 'c'].map((id) => ({
      type: 'DAMAGE_DEALT',
      sourceId: 'me',
      targetId: id,
      amount: 1,
      hp: 1,
    }));
    expect(sounds(hits)).toEqual(['hit', 'hit']);

    const busy: GameEvent[] = [];
    for (let i = 0; i < 6; i++) {
      busy.push({ type: 'CARD_PLAYED', playerId: 'me', card: card(`c${i}`) });
      busy.push({ type: 'HEALED', playerId: 'me', amount: 1, hp: 5 });
      busy.push({ type: 'GUARD_RAISED', playerId: 'me', card: card(`g${i}`), durability: 1 });
      busy.push({ type: 'DECK_RESHUFFLED', playerId: 'me', count: 9 });
      busy.push({ type: 'CARD_DISCARDED', playerId: 'me', card: card(`d${i}`), reason: 'random' });
    }
    busy.push({ type: 'GAME_FINISHED', winnerId: 'me' });
    const result = sounds(busy);
    expect(result).toHaveLength(9);
    expect(result.at(-1)).toBe('victory');
  });
});
