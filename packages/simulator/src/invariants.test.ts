import { createGame, type GameState } from '@crypt-brawl/engine';
import { CATALOG } from '@crypt-brawl/game-data';
import { describe, expect, it } from 'vitest';
import { checkInvariants } from './invariants.js';

const fresh = (): GameState =>
  createGame(
    {
      seed: 'inv',
      players: [
        { id: 'a', heroId: 'brakka' },
        { id: 'b', heroId: 'sella' },
      ],
    },
    CATALOG,
  ).state;

describe('checkInvariants', () => {
  it('passes a freshly created match', () => {
    expect(checkInvariants(fresh())).toEqual([]);
  });

  it.each<[string, (s: GameState) => void, RegExp]>([
    ['HP above max', (s) => (s.players[0]!.hp = 11), /11 HP/],
    ['a lost card', (s) => s.players[1]!.drawPile.pop(), /29 cards/],
    ['a duplicated card', (s) => s.players[0]!.hand.push(s.players[1]!.hand[0]!), /duplicate/],
    ['0 HP but still in', (s) => (s.players[1]!.hp = 0), /not knocked out/],
    ['no plays left mid-turn', (s) => (s.playsRemaining = 0), /playsRemaining/],
    ['a winner while playing', (s) => (s.winnerId = 'a'), /winner/],
    [
      'a broken guard',
      (s) => {
        const card = s.players[0]!.hand.pop()!;
        s.players[0]!.guards.push({ card, durability: 0, maxDurability: 2 });
      },
      /durability 0\/2/,
    ],
  ])('catches %s', (_name, corrupt, message) => {
    const s = fresh();
    corrupt(s);
    expect(checkInvariants(s).join('; ')).toMatch(message);
  });
});
