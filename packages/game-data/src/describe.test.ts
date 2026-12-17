import type { CardInstance, GameEvent } from '@crypt-brawl/engine';
import { describe, expect, it } from 'vitest';
import { describeEvent } from './describe.js';

const names: Record<string, string> = { a: 'Ana', b: 'Ben' };
const name = (id: string) => names[id] ?? '?';
const card = (cardId: string): CardInstance => ({ uid: 'u1', cardId });

describe('describeEvent', () => {
  const cases: Array<[GameEvent, string | null]> = [
    [
      { type: 'GAME_STARTED', seats: ['a', 'b'], firstPlayerId: 'b' },
      'The brawl begins. Ben goes first.',
    ],
    [{ type: 'TURN_STARTED', playerId: 'a', turnNumber: 2 }, "Ana's turn."],
    [{ type: 'CARD_PLAYED', playerId: 'a', card: card('sella.firebolt') }, 'Ana played Firebolt.'],
    [
      { type: 'DAMAGE_DEALT', sourceId: 'a', targetId: 'b', amount: 2, hp: 8 },
      'Ben took 2 damage (8 HP left).',
    ],
    [{ type: 'HEALED', playerId: 'a', amount: 1, hp: 10 }, 'Ana healed 1 (10 HP).'],
    [
      { type: 'GUARD_RAISED', playerId: 'a', card: card('ryn.parry'), durability: 2 },
      'Ana raised Parry (🛡 2).',
    ],
    [
      { type: 'GUARD_DAMAGED', ownerId: 'b', guardUid: 'g', amount: 1, durability: 1 },
      "Ben's guard absorbed 1 (🛡 1 left).",
    ],
    [{ type: 'GUARD_DAMAGED', ownerId: 'b', guardUid: 'g', amount: 1, durability: 0 }, null],
    [
      { type: 'GUARD_DESTROYED', ownerId: 'b', card: card('brakka.iron-wall') },
      "Ben's Iron Wall was destroyed.",
    ],
    [{ type: 'GUARDS_REPAIRED', playerId: 'a' }, 'Ana repaired their guards.'],
    [{ type: 'PLAYS_GRANTED', playerId: 'a', count: 1, playsRemaining: 1 }, null],
    [{ type: 'CARDS_DRAWN', playerId: 'a', count: 1, reason: 'turn' }, null],
    [{ type: 'CARDS_DRAWN', playerId: 'a', count: 2, reason: 'refill' }, 'Ana drew 2 cards.'],
    [{ type: 'CARDS_DRAWN', playerId: 'a', count: 1, reason: 'effect' }, 'Ana drew 1 card.'],
    [{ type: 'DECK_RESHUFFLED', playerId: 'a', count: 9 }, 'Ana reshuffled their discard pile.'],
    [
      { type: 'CARD_DISCARDED', playerId: 'b', card: card('sella.spark'), reason: 'random' },
      'Ben discarded Spark.',
    ],
    [
      { type: 'CARD_RECOVERED', playerId: 'a', card: card('mortis.bone-spike') },
      'Ana took Bone Spike back from the grave.',
    ],
    [{ type: 'TURN_SKIPPED', playerId: 'b' }, 'Ben had nothing to play and was skipped.'],
    [{ type: 'PLAYER_KNOCKED_OUT', playerId: 'b', reason: 'damage' }, 'Ben was knocked out!'],
    [{ type: 'PLAYER_KNOCKED_OUT', playerId: 'b', reason: 'left' }, 'Ben left the match.'],
    [
      { type: 'PLAYER_KNOCKED_OUT', playerId: 'b', reason: 'disconnected' },
      'Ben disconnected and forfeited.',
    ],
    [{ type: 'GAME_FINISHED', winnerId: 'a' }, 'Ana wins!'],
  ];
  it.each(cases)('%o → %s', (event, text) => {
    expect(describeEvent(event, name)).toBe(text);
  });
});
