/**
 * Does the heuristic bot make sensible decisions? Each test sets up a position by
 * hand and checks the move the bot picks.
 */
import {
  applyAction,
  createGame,
  HERO_IDS,
  seedRng,
  type GameAction,
  type GameState,
} from '@crypt-brawl/engine';
import { buildState, uidOf, type PlayerSpec } from '@crypt-brawl/engine/testing';
import { CATALOG } from '@crypt-brawl/game-data';
import { describe, expect, it } from 'vitest';
import { randomAction } from './bot.js';
import { playMatch } from './compare-bots.js';
import { cardValue, heuristicAction, legalPlays } from './heuristic-bot.js';
import { checkInvariants } from './invariants.js';

const pile = (n: number) => Array<string>(n).fill('brakka.hammer-blow');
const brakka = (spec: Partial<PlayerSpec> = {}): PlayerSpec => ({
  id: 'brakka',
  heroId: 'brakka',
  drawPile: pile(6),
  ...spec,
});
const sella = (spec: Partial<PlayerSpec> = {}): PlayerSpec => ({
  id: 'sella',
  heroId: 'sella',
  drawPile: pile(6),
  hand: ['sella.firebolt', 'sella.spark', 'sella.scorch'],
  ...spec,
});

/** The bot's move, plus the name of the card it plays. */
function decide(state: GameState, seed = 'test') {
  const action = heuristicAction(state, CATALOG, state.activePlayerId, seedRng(seed));
  if (action.type !== 'PLAY_CARD') throw new Error('expected a card play');
  const me = state.players.find((p) => p.id === state.activePlayerId)!;
  const card = me.hand.find((c) => c.uid === action.cardUid)!;
  return { action, card: card.cardId };
}

describe('heuristic bot: decisions', () => {
  it('takes a knockout when it has one', () => {
    const state = buildState(
      {
        players: [
          brakka({ hand: ['brakka.steady-breath', 'brakka.hammer-blow'], hp: 6 }),
          sella({ hp: 2 }),
        ],
      },
      CATALOG,
    );
    const { action, card } = decide(state);
    expect(card).toBe('brakka.hammer-blow');
    expect(action.choices?.target).toBe('sella');
  });

  it("doesn't play Shield Slam with no guards (it would deal 0)", () => {
    const state = buildState(
      { players: [brakka({ hand: ['brakka.shield-slam', 'brakka.hammer-blow'] }), sella()] },
      CATALOG,
    );
    expect(decide(state).card).toBe('brakka.hammer-blow');
  });

  it('plays Shield Slam when its guards make it the biggest hit', () => {
    const state = buildState(
      {
        players: [
          brakka({
            hand: ['brakka.shield-slam', 'brakka.hammer-blow'],
            guards: [['brakka.iron-wall', 3]],
          }),
          sella(),
        ],
      },
      CATALOG,
    );
    expect(decide(state).card).toBe('brakka.shield-slam');
  });

  it('plans the order of its plays: guard first, then Shield Slam', () => {
    // Hold the Line raises a guard and gives an extra play; Shield Slam then hits for 1.
    // Shield Slam first would deal 0 and end the turn.
    const state = buildState(
      { players: [brakka({ hand: ['brakka.shield-slam', 'brakka.hold-the-line'] }), sella()] },
      CATALOG,
    );
    expect(decide(state).card).toBe('brakka.hold-the-line');
  });

  it('melts the biggest guard with Melt Armor', () => {
    const state = buildState(
      {
        players: [
          sella({ hand: ['sella.melt-armor'] }),
          brakka({
            guards: [
              ['brakka.buckler-bash', 1],
              ['brakka.iron-wall', 3],
            ],
            hand: ['brakka.hammer-blow'],
          }),
        ],
      },
      CATALOG,
    );
    const { action } = decide(state);
    expect(action.choices?.guardUid).toBe(uidOf(state, 'brakka', 'brakka.iron-wall', 'guards'));
  });

  it('hits the leader when it has a choice', () => {
    const state = buildState(
      {
        players: [
          brakka({ hand: ['brakka.hammer-blow'] }),
          sella({ hp: 4 }),
          { id: 'mortis', heroId: 'mortis', hp: 9, drawPile: pile(6), hand: ['mortis.bone-spike'] },
        ],
      },
      CATALOG,
    );
    expect(decide(state).action.choices?.target).toBe('mortis');
  });
});

describe('heuristic bot: move generation', () => {
  it('offers Kindling discards of the weakest cards first', () => {
    const state = buildState(
      {
        players: [
          sella({ hand: ['sella.kindling', 'sella.scorch', 'sella.spark', 'sella.ash-ward'] }),
          brakka({ hand: ['brakka.hammer-blow'] }),
        ],
      },
      CATALOG,
    );
    const kindling = uidOf(state, 'sella', 'sella.kindling');
    const discards = legalPlays(state, 'sella', CATALOG)
      .filter((a): a is Extract<GameAction, { type: 'PLAY_CARD' }> => a.type === 'PLAY_CARD')
      .filter((a) => a.cardUid === kindling)
      .map((a) => a.choices?.discardUids ?? []);
    expect(discards.map((d) => d.length)).toEqual([0, 1, 2, 3]);

    // Whatever it throws away is never better than what it keeps.
    const hand = state.players[0]!.hand;
    const value = (uid: string) =>
      cardValue(CATALOG.cards[hand.find((c) => c.uid === uid)!.cardId]!);
    for (const thrown of discards.slice(1, 3)) {
      const kept = hand.filter((c) => c.uid !== kindling && !thrown.includes(c.uid));
      const worstKept = Math.min(...kept.map((c) => value(c.uid)));
      expect(Math.max(...thrown.map(value))).toBeLessThanOrEqual(worstKept);
    }
  });

  it('lists each card once even with two copies in hand', () => {
    const state = buildState(
      { players: [brakka({ hand: ['brakka.hammer-blow', 'brakka.hammer-blow'] }), sella()] },
      CATALOG,
    );
    expect(legalPlays(state, 'brakka', CATALOG)).toHaveLength(1);
  });
});

describe('heuristic bot: plays fair', () => {
  it("makes the same move whatever the hidden cards are (it can't see them)", () => {
    // Same public information, different hidden cards: Sella's hand and draw pile
    // swap contents, and Brakka's own draw pile is in a different order.
    const ownPile = ['brakka.iron-wall', 'brakka.crushing-swing', 'brakka.rally-cry'];
    const make = (sellaHand: string[], sellaPile: string[], brakkaPile: string[]) =>
      buildState(
        {
          players: [
            brakka({
              hand: ['brakka.tower-shield', 'brakka.rally-cry', 'brakka.war-rations'],
              drawPile: brakkaPile,
              hp: 7,
            }),
            sella({ hand: sellaHand, drawPile: sellaPile, hp: 6 }),
          ],
        },
        CATALOG,
      );
    const a = make(
      ['sella.scorch', 'sella.scorch', 'sella.firestorm'],
      ['sella.ash-ward', 'sella.ash-ward', 'sella.ash-ward'],
      ownPile,
    );
    const b = make(
      ['sella.ash-ward', 'sella.ash-ward', 'sella.ash-ward'],
      ['sella.scorch', 'sella.scorch', 'sella.firestorm'],
      [...ownPile].reverse(),
    );
    for (const seed of ['s1', 's2', 's3']) {
      const moveA = decide(a, seed);
      const moveB = decide(b, seed);
      expect(moveB.card).toBe(moveA.card);
      expect(moveB.action.choices).toEqual(moveA.action.choices);
    }
  });
});

describe('heuristic bot: full matches', () => {
  it('only ever makes legal moves, with 2, 3 and 4 players', () => {
    for (const count of [2, 3, 4]) {
      for (let m = 0; m < 5; m++) {
        const heroes = HERO_IDS.slice(m % 4)
          .concat(HERO_IDS.slice(0, m % 4))
          .slice(0, count);
        let { state } = createGame(
          {
            seed: `full-${count}-${m}`,
            players: heroes.map((heroId, i) => ({ id: `p${i}`, heroId })),
          },
          CATALOG,
        );
        const rng = seedRng(`bot-${count}-${m}`);
        while (state.status === 'playing') {
          const action = heuristicAction(state, CATALOG, state.activePlayerId, rng);
          const result = applyAction(state, action, CATALOG);
          expect(result.ok, `rejected move in full-${count}-${m}`).toBe(true);
          if (!result.ok) return;
          state = result.state;
          expect(checkInvariants(state)).toEqual([]);
        }
      }
    }
  });

  it('beats the random bot in most matches', () => {
    let wins = 0;
    let matches = 0;
    for (let i = 0; i < 160; i++) {
      const mine = HERO_IDS[i % 4]!;
      const theirs = HERO_IDS[(i + 1 + (i >> 2)) % 4]!;
      if (mine === theirs) continue; // two players can't pick the same hero
      matches++;
      const swap = i % 2 === 1;
      const winner = playMatch(
        swap ? [theirs, mine] : [mine, theirs],
        swap ? [randomAction, heuristicAction] : [heuristicAction, randomAction],
        `vs-random-${i}`,
      );
      if (winner === (swap ? 1 : 0)) wins++;
    }
    expect(wins / matches).toBeGreaterThan(0.7);
  });
});
