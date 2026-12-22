import { describe, expect, it } from 'vitest';
import type { GameAction } from './actions.js';
import { cardNeeds } from './cards.js';
import { applyAction, createGame } from './engine.js';
import type { GameState } from './state.js';
import { TEST_CATALOG as C } from './test-fixtures.js';
import {
  buildState,
  cardsIn,
  guardsOf,
  play,
  player,
  uidOf,
  type PlayerSpec,
  type StateSpec,
} from './testing.js';
import { viewFor } from './view.js';

const A = (spec: Omit<PlayerSpec, 'id' | 'heroId'> = {}): PlayerSpec => ({
  id: 'a',
  heroId: 'brakka',
  ...spec,
});
const B = (spec: Omit<PlayerSpec, 'id' | 'heroId'> = {}): PlayerSpec => ({
  id: 'b',
  heroId: 'sella',
  ...spec,
});
const Cp = (spec: Omit<PlayerSpec, 'id' | 'heroId'> = {}): PlayerSpec => ({
  id: 'c',
  heroId: 'mortis',
  ...spec,
});

const filler = (n: number) => Array<string>(n).fill('t.mend2');
const state = (spec: StateSpec) => buildState(spec, C);

function reject(s: GameState, action: GameAction) {
  const result = applyAction(s, action, C);
  if (result.ok) throw new Error('expected the action to be rejected');
  return result.error;
}

const cardTotal = (s: GameState, id: string) => {
  const p = player(s, id);
  return p.hand.length + p.drawPile.length + p.discardPile.length + p.guards.length;
};

describe('R-3 setup', () => {
  const setup = (seed: string, count = 3) =>
    createGame(
      {
        seed,
        players: (['brakka', 'sella', 'mortis', 'ryn'] as const)
          .slice(0, count)
          .map((heroId, i) => ({ id: `p${i}`, heroId })),
      },
      C,
    );

  it('starts everyone at 10 HP with 3 cards, and the first player draws 1 more', () => {
    const { state: s } = setup('seed-1');
    for (const p of s.players) {
      expect(p.hp).toBe(10);
      const expected = p.id === s.activePlayerId ? 4 : 3;
      expect(p.hand).toHaveLength(expected);
      expect(cardTotal(s, p.id)).toBe(30);
    }
    expect(s.playsRemaining).toBe(1);
    expect(s.turnNumber).toBe(1);
  });

  it('is fully determined by the seed', () => {
    expect(setup('same').state).toEqual(setup('same').state);
    expect(setup('one').state).not.toEqual(setup('two').state);
  });

  it('gives every card a unique uid', () => {
    const { state: s } = setup('uids', 4);
    const uids = s.players.flatMap((p) => [...p.hand, ...p.drawPile].map((c) => c.uid));
    expect(new Set(uids).size).toBe(120);
  });

  it('picks the first player at random', () => {
    const firsts = new Set(
      Array.from({ length: 40 }, (_, i) => setup(`first-${i}`).state.activePlayerId),
    );
    expect(firsts).toEqual(new Set(['p0', 'p1', 'p2']));
  });

  it('emits GAME_STARTED, setup draws and the first TURN_STARTED', () => {
    const { events } = setup('events', 3);
    expect(events[0]?.type).toBe('GAME_STARTED');
    expect(events.filter((e) => e.type === 'CARDS_DRAWN' && e.reason === 'setup')).toHaveLength(3);
    expect(events.at(-2)?.type).toBe('TURN_STARTED');
    expect(events.at(-1)).toMatchObject({ type: 'CARDS_DRAWN', reason: 'turn', count: 1 });
  });

  it('R-5.1: in a 2-player match the first player skips the first draw', () => {
    const { state: s, events } = setup('duel', 2);
    expect(events.at(-1)?.type).toBe('TURN_STARTED');
    for (const p of s.players) expect(p.hand).toHaveLength(3);

    // From the second turn on, everyone draws as usual.
    const first = s.activePlayerId;
    const card = s.players
      .find((p) => p.id === first)!
      .hand.find((c) => {
        const def = C.cards[c.cardId]!;
        // No extra play and no discard for the opponent, so only the turn draw changes their hand.
        return !def.effects.some((e) => e.type === 'SURGE' || e.type === 'RANDOM_DISCARD');
      })!;
    const needs = cardNeeds(C.cards[card.cardId]!);
    const other = s.players.find((p) => p.id !== first)!.id;
    const result = applyAction(
      s,
      {
        type: 'PLAY_CARD',
        playerId: first,
        cardUid: card.uid,
        choices: needs.target
          ? { target: other }
          : needs.hits
            ? { hitTargets: Array(needs.hits).fill(other) }
            : {},
      },
      C,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.activePlayerId).toBe(other);
    expect(result.state.players.find((p) => p.id === other)!.hand).toHaveLength(4);
  });

  it('rejects bad player counts and duplicate heroes', () => {
    expect(() => setup('x', 1)).toThrow();
    expect(() =>
      createGame(
        {
          seed: 'x',
          players: [
            { id: 'a', heroId: 'ryn' },
            { id: 'b', heroId: 'ryn' },
          ],
        },
        C,
      ),
    ).toThrow(/different hero/);
    expect(() =>
      createGame(
        {
          seed: 'x',
          players: [
            { id: 'a', heroId: 'ryn' },
            { id: 'a', heroId: 'sella' },
          ],
        },
        C,
      ),
    ).toThrow(/unique/);
  });
});

describe('R-5 turns', () => {
  it('passes the turn after one play and the next player draws 1', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.strike1', 't.mend2'] }),
        B({ hand: ['t.mend2'], drawPile: ['t.strike2'] }),
      ],
    });
    const { state: s1, events } = play(s0, C, 'a', 't.strike1', { target: 'b' });
    expect(s1.activePlayerId).toBe('b');
    expect(s1.playsRemaining).toBe(1);
    expect(s1.turnNumber).toBe(2);
    expect(cardsIn(s1, 'b', 'hand')).toEqual(['t.mend2', 't.strike2']);
    expect(events.map((e) => e.type)).toEqual([
      'CARD_PLAYED',
      'DAMAGE_DEALT',
      'TURN_STARTED',
      'CARDS_DRAWN',
    ]);
  });

  it('R-5.6: a Surge refunds the play, and two Surges net one extra play', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.strike1-surge', 't.surge2', 't.mend2', 't.mend2'] }),
        B({ hand: filler(1) }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.strike1-surge', { target: 'b' }).state;
    expect(s1.activePlayerId).toBe('a');
    expect(s1.playsRemaining).toBe(1);
    const s2 = play(s1, C, 'a', 't.surge2').state;
    expect(s2.playsRemaining).toBe(2);
    const s3 = play(s2, C, 'a', 't.mend2').state;
    expect(s3.activePlayerId).toBe('a');
    const s4 = play(s3, C, 'a', 't.mend2').state;
    expect(s4.activePlayerId).toBe('b');
  });

  it('rejects plays out of turn, unknown cards and unknown players', () => {
    const s0 = state({ players: [A({ hand: ['t.strike1'] }), B({ hand: ['t.strike1'] })] });
    expect(
      reject(s0, {
        type: 'PLAY_CARD',
        playerId: 'b',
        cardUid: uidOf(s0, 'b', 't.strike1'),
        choices: { target: 'a' },
      }).code,
    ).toBe('NOT_YOUR_TURN');
    expect(reject(s0, { type: 'PLAY_CARD', playerId: 'a', cardUid: 'nope' }).code).toBe(
      'CARD_NOT_IN_HAND',
    );
    expect(reject(s0, { type: 'PLAY_CARD', playerId: 'zed', cardUid: 'nope' }).code).toBe(
      'UNKNOWN_PLAYER',
    );
  });

  it('skips knocked-out players when passing the turn', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.mend2'] }),
        B({ knockedOut: true }),
        Cp({ hand: filler(1), drawPile: filler(1) }),
      ],
    });
    expect(play(s0, C, 'a', 't.mend2').state.activePlayerId).toBe('c');
  });

  it('R-5.7: a player with nothing to play is skipped', () => {
    const s0 = state({
      players: [A({ hand: ['t.mend2'], drawPile: filler(2) }), B(), Cp({ hand: filler(1) })],
    });
    const { state: s1, events } = play(s0, C, 'a', 't.mend2');
    expect(events.some((e) => e.type === 'TURN_SKIPPED' && e.playerId === 'b')).toBe(true);
    expect(s1.activePlayerId).toBe('c');
  });

  it('never modifies the input state', () => {
    const s0 = state({ players: [A({ hand: ['t.strike3'] }), B({ hand: filler(1) })] });
    const before = JSON.stringify(s0);
    play(s0, C, 'a', 't.strike3', { target: 'b' });
    expect(JSON.stringify(s0)).toBe(before);
  });
});

describe('R-6 drawing', () => {
  it('R-6.1: an empty hand draws 2 after a card resolves, even mid-turn', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.surge'], drawPile: ['t.strike1', 't.strike2', 't.mend2'] }),
        B({ hand: filler(1) }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.surge').state;
    expect(s1.activePlayerId).toBe('a');
    expect(cardsIn(s1, 'a', 'hand')).toEqual(['t.strike1', 't.strike2']);
  });

  it('R-6.1: refills other players too (after a random discard)', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.pact', 't.mend2'] }),
        B({ hand: ['t.strike1'], drawPile: filler(3) }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.pact').state;
    expect(cardsIn(s1, 'b', 'discardPile')).toEqual(['t.strike1']);
    // b draws 2 (refill), then 1 more at the start of b's turn.
    expect(player(s1, 'b').hand).toHaveLength(3);
  });

  it('R-6.2: reshuffles the discard pile when the draw pile runs out', () => {
    const s0 = state({
      players: [
        A({
          hand: ['t.draw2', 't.mend2'],
          drawPile: ['t.strike1'],
          discardPile: ['t.strike2', 't.strike3'],
        }),
        B({ hand: filler(1) }),
      ],
    });
    const { state: s1, events } = play(s0, C, 'a', 't.draw2');
    expect(events.some((e) => e.type === 'DECK_RESHUFFLED')).toBe(true);
    expect(player(s1, 'a').hand).toHaveLength(3);
    // t.draw2 itself was still resolving, so it was not part of the reshuffle.
    expect(cardsIn(s1, 'a', 'discardPile')).toEqual(['t.draw2']);
    expect(cardTotal(s1, 'a')).toBe(5);
  });

  it('R-6.3: draws are lost when both piles are empty', () => {
    const s0 = state({ players: [A({ hand: ['t.draw2', 't.mend2'] }), B({ hand: filler(1) })] });
    const s1 = play(s0, C, 'a', 't.draw2').state;
    expect(cardsIn(s1, 'a', 'hand')).toEqual(['t.mend2']);
  });
});

describe('R-7 damage and R-8 guards', () => {
  it('R-8.1: a guard card stays in play and its other symbols still resolve', () => {
    const s0 = state({
      players: [A({ hand: ['t.guard2-draw1'], drawPile: ['t.strike1'] }), B({ hand: filler(1) })],
    });
    const s1 = play(s0, C, 'a', 't.guard2-draw1').state;
    expect(guardsOf(s1, 'a')).toEqual([['t.guard2-draw1', 2]]);
    expect(cardsIn(s1, 'a', 'hand')).toEqual(['t.strike1']);
  });

  it('R-7.1/R-7.2: oldest guard first, damage carries over, destroyed guards are discarded', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.strike3'] }),
        B({
          hp: 6,
          hand: filler(1),
          drawPile: filler(1),
          guards: [
            ['t.guard1', 1],
            ['t.guard3', 3],
          ],
        }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.strike3', { target: 'b' }).state;
    expect(guardsOf(s1, 'b')).toEqual([['t.guard3', 1]]);
    expect(cardsIn(s1, 'b', 'discardPile')).toEqual(['t.guard1']);
    expect(player(s1, 'b').hp).toBe(6);
  });

  it('R-7.2: damage left after the last guard reaches HP', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.strike3'] }),
        B({ hp: 6, hand: filler(1), guards: [['t.guard1', 1]] }),
      ],
    });
    expect(player(play(s0, C, 'a', 't.strike3', { target: 'b' }).state, 'b').hp).toBe(4);
  });

  it('R-8.2: guard damage persists between turns', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.strike1'] }),
        B({ hand: filler(1), drawPile: filler(1), guards: [['t.guard3', 3]] }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.strike1', { target: 'b' }).state;
    expect(guardsOf(s1, 'b')).toEqual([['t.guard3', 2]]);
  });

  it('R-3.2/E7: healing never exceeds 10 HP', () => {
    const s0 = state({ players: [A({ hp: 9, hand: ['t.mend2'] }), B({ hand: filler(1) })] });
    const { state: s1, events } = play(s0, C, 'a', 't.mend2');
    expect(player(s1, 'a').hp).toBe(10);
    expect(events.find((e) => e.type === 'HEALED')).toMatchObject({ amount: 1 });
    const full = state({ players: [A({ hand: ['t.mend2'] }), B({ hand: filler(1) })] });
    expect(play(full, C, 'a', 't.mend2').events.some((e) => e.type === 'HEALED')).toBe(false);
  });
});

describe('R-9 knockouts and winning', () => {
  it('R-9.1: a hero at 0 HP is knocked out and their cards leave the game', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.strike3'] }),
        B({ hp: 2, hand: filler(2), drawPile: filler(5) }),
        Cp({ hand: filler(1), drawPile: filler(1) }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.strike3', { target: 'b' }).state;
    const b = player(s1, 'b');
    expect(b).toMatchObject({
      hp: 0,
      knockedOut: true,
      hand: [],
      drawPile: [],
      discardPile: [],
      guards: [],
    });
    expect(s1.status).toBe('playing');
    expect(s1.activePlayerId).toBe('c');
  });

  it('R-9.2: knocking out the last opponent wins at once, even with plays left', () => {
    const s0 = state({
      players: [A({ hand: ['t.strike1-surge', 't.mend2'] }), B({ hp: 1, hand: filler(1) })],
    });
    const { state: s1, events } = play(s0, C, 'a', 't.strike1-surge', { target: 'b' });
    expect(s1.status).toBe('finished');
    expect(s1.winnerId).toBe('a');
    expect(events.at(-1)).toEqual({ type: 'GAME_FINISHED', winnerId: 'a' });
    expect(
      reject(s1, { type: 'PLAY_CARD', playerId: 'a', cardUid: uidOf(s1, 'a', 't.mend2') }).code,
    ).toBe('GAME_OVER');
  });

  it('R-9.4: GAME_FINISHED is the last event even when the winning card keeps resolving', () => {
    // Life Leech knocks out the last opponent, then still heals its player.
    const s0 = state({ players: [A({ hp: 5, hand: ['t.leech'] }), B({ hp: 2, hand: filler(1) })] });
    const { state: s1, events } = play(s0, C, 'a', 't.leech', { target: 'b' });
    expect(player(s1, 'a').hp).toBe(7);
    expect(events.map((e) => e.type)).toEqual([
      'CARD_PLAYED',
      'DAMAGE_DEALT',
      'PLAYER_KNOCKED_OUT',
      'HEALED',
      'GAME_FINISHED',
    ]);
  });

  it('R-9.3: forfeiting on your own turn passes the turn', () => {
    const s0 = state({
      players: [
        A({ hand: filler(1) }),
        B({ hand: filler(1), drawPile: filler(1) }),
        Cp({ hand: filler(1) }),
      ],
    });
    const result = applyAction(s0, { type: 'FORFEIT', playerId: 'a', reason: 'disconnected' }, C);
    if (!result.ok) throw new Error(result.error.message);
    expect(player(result.state, 'a').knockedOut).toBe(true);
    expect(result.state.activePlayerId).toBe('b');
  });

  it('R-9.3/R-9.4: a forfeit that leaves one hero ends the match', () => {
    const s0 = state({ players: [A({ hand: filler(1) }), B({ hand: filler(1) })] });
    const result = applyAction(s0, { type: 'FORFEIT', playerId: 'b', reason: 'left' }, C);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.state).toMatchObject({ status: 'finished', winnerId: 'a' });
    expect(reject(result.state, { type: 'FORFEIT', playerId: 'a', reason: 'left' }).code).toBe(
      'GAME_OVER',
    );
  });

  it('rejects actions from knocked-out players', () => {
    const s0 = state({
      players: [A({ hand: filler(1) }), B({ knockedOut: true }), Cp({ hand: filler(1) })],
    });
    expect(reject(s0, { type: 'FORFEIT', playerId: 'b', reason: 'left' }).code).toBe(
      'PLAYER_KNOCKED_OUT',
    );
  });
});

describe('R-10 choices', () => {
  const s0 = state({
    players: [
      A({
        hand: ['t.strike1', 't.mend2', 't.flurry', 't.cycle', 't.recover', 't.melt'],
        discardPile: ['t.recover', 't.strike3'],
      }),
      B({ hand: filler(1) }),
      Cp({ knockedOut: true }),
    ],
  });
  const playA = (cardId: string, choices: object) =>
    reject(s0, { type: 'PLAY_CARD', playerId: 'a', cardUid: uidOf(s0, 'a', cardId), choices });

  it.each([
    ['a strike without a target', 't.strike1', {}],
    ['a strike at yourself', 't.strike1', { target: 'a' }],
    ['a strike at a knocked-out player', 't.strike1', { target: 'c' }],
    ['a target on a card without one', 't.mend2', { target: 'b' }],
    ['Flurry with too few hits', 't.flurry', { hitTargets: ['b', 'b'] }],
    ['Flurry hitting a knocked-out player', 't.flurry', { hitTargets: ['b', 'b', 'c'] }],
    ['discarding the card being played', 't.cycle', { discardUids: ['a:4'] }],
    ['discarding more than 3', 't.cycle', { discardUids: ['a:1', 'a:2', 'a:3', 'a:5'] }],
    ['discarding the same card twice', 't.cycle', { discardUids: ['a:1', 'a:1'] }],
    ['recovering an excluded card', 't.recover', { recoverUid: 'a:7' }],
    ['recovering a card not in the discard pile', 't.recover', { recoverUid: 'a:1' }],
    ['destroying a guard that is not in play', 't.melt', { guardUid: 'nope' }],
    ['choices the card does not use', 't.mend2', { discardUids: [] }],
  ])('rejects %s', (_name, cardId, choices) => {
    expect(playA(cardId, choices).code).toBe('INVALID_CHOICE');
  });
});

describe('powers', () => {
  it('STRIKE_EACH_OPPONENT hits each opponent through their own guards (E2)', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.storm'] }),
        B({ hand: filler(1), drawPile: filler(1), guards: [['t.guard1', 1]] }),
        Cp({ hand: filler(1) }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.storm').state;
    expect(player(s1, 'b').hp).toBe(10);
    expect(guardsOf(s1, 'b')).toEqual([]);
    expect(player(s1, 'c').hp).toBe(9);
  });

  it('STRIKE_PER_HIT resolves each hit and skips targets already out (E9)', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.flurry'] }),
        B({ hp: 1, hand: filler(1) }),
        Cp({ hand: filler(1), drawPile: filler(1) }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.flurry', { hitTargets: ['b', 'b', 'c'] }).state;
    expect(player(s1, 'b').knockedOut).toBe(true);
    expect(player(s1, 'c').hp).toBe(9);
  });

  it('GUARD_SLAM deals your total guard durability, capped, without hurting your guards (E8)', () => {
    const s0 = state({
      players: [
        A({
          hand: ['t.slam'],
          guards: [
            ['t.guard3', 3],
            ['t.guard3', 3],
          ],
        }),
        B({ hand: filler(1), drawPile: filler(1) }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.slam', { target: 'b' }).state;
    expect(player(s1, 'b').hp).toBe(6);
    expect(guardsOf(s1, 'a')).toEqual([
      ['t.guard3', 3],
      ['t.guard3', 3],
    ]);
  });

  it('REPAIR_GUARDS restores durability', () => {
    const s0 = state({
      players: [
        A({ hp: 5, hand: ['t.repair'], guards: [['t.guard3', 1]] }),
        B({ hand: filler(1) }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.repair').state;
    expect(guardsOf(s1, 'a')).toEqual([['t.guard3', 3]]);
    expect(player(s1, 'a').hp).toBe(6);
  });

  it('DESTROY_GUARD removes any guard regardless of durability (R-7.4), and is optional', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.melt'], drawPile: filler(2) }),
        B({ hand: filler(1), drawPile: filler(1), guards: [['t.guard3', 3]] }),
      ],
    });
    const s1 = play(s0, C, 'a', 't.melt', { guardUid: uidOf(s0, 'b', 't.guard3', 'guards') }).state;
    expect(guardsOf(s1, 'b')).toEqual([]);
    expect(cardsIn(s1, 'b', 'discardPile')).toEqual(['t.guard3']);
    const skipped = play(s0, C, 'a', 't.melt').state;
    expect(guardsOf(skipped, 'b')).toEqual([['t.guard3', 3]]);
  });

  it('CYCLE_HAND discards the chosen cards then draws that many plus 1 (E5)', () => {
    const s0 = state({
      players: [
        A({ hand: ['t.cycle', 't.strike1', 't.strike2', 't.mend2'], drawPile: filler(5) }),
        B({ hand: filler(1) }),
      ],
    });
    const chosen = [uidOf(s0, 'a', 't.strike1'), uidOf(s0, 'a', 't.strike2')];
    const s1 = play(s0, C, 'a', 't.cycle', { discardUids: chosen }).state;
    expect(cardsIn(s1, 'a', 'discardPile')).toEqual(['t.strike1', 't.strike2', 't.cycle']);
    expect(player(s1, 'a').hand).toHaveLength(4);
    const none = play(s0, C, 'a', 't.cycle').state;
    expect(player(none, 'a').hand).toHaveLength(4);
  });

  it('LEECH heals only by HP damage dealt (E1)', () => {
    const run = (guards: Array<[string, number]>) => {
      const s0 = state({
        players: [A({ hp: 5, hand: ['t.leech'] }), B({ hand: filler(1), guards })],
      });
      return player(play(s0, C, 'a', 't.leech', { target: 'b' }).state, 'a').hp;
    };
    expect(run([])).toBe(7);
    expect(run([['t.guard1', 1]])).toBe(6);
    expect(run([['t.guard3', 2]])).toBe(5);
  });

  it('RECOVER_FROM_DISCARD moves a chosen card to hand', () => {
    const s0 = state({
      players: [A({ hand: ['t.recover'], discardPile: ['t.strike3'] }), B({ hand: filler(1) })],
    });
    const s1 = play(s0, C, 'a', 't.recover', {
      recoverUid: uidOf(s0, 'a', 't.strike3', 'discardPile'),
    }).state;
    expect(cardsIn(s1, 'a', 'hand')).toContain('t.strike3');
  });

  it('RANDOM_DISCARD on a chosen opponent, deterministic for a given seed', () => {
    const spec = (seed: string): StateSpec => ({
      seed,
      players: [
        A({ hand: ['t.disarm', 't.mend2'] }),
        B({ hand: ['t.strike1', 't.strike2', 't.strike3'] }),
      ],
    });
    const discarded = (seed: string) =>
      cardsIn(
        play(state(spec(seed)), C, 'a', 't.disarm', { target: 'b' }).state,
        'b',
        'discardPile',
      );
    expect(discarded('s1')).toHaveLength(1);
    expect(discarded('s1')).toEqual(discarded('s1'));
    const seen = new Set(Array.from({ length: 30 }, (_, i) => discarded(`s${i}`)[0]));
    expect(seen.size).toBe(3);
  });
});

describe('R-11 viewFor', () => {
  const s0 = state({
    players: [
      A({ hand: ['t.strike1', 't.strike2'], drawPile: filler(4) }),
      B({ hand: ['t.mend2'], drawPile: filler(2), guards: [['t.guard1', 1]] }),
    ],
  });

  it("shows the viewer's own hand and only counts for others", () => {
    const view = viewFor(s0, 'a');
    expect(view.you?.hand.map((c) => c.cardId)).toEqual(['t.strike1', 't.strike2']);
    const b = view.players.find((p) => p.id === 'b')!;
    expect(b).toMatchObject({ handCount: 1, drawPileCount: 2 });
    expect(b.guards).toHaveLength(1);
  });

  it("never contains the RNG, draw piles or anyone else's hand", () => {
    const json = JSON.stringify(viewFor(s0, 'a'));
    expect(json).not.toContain('rng');
    expect(json).not.toContain('drawPile"');
    expect(json).not.toContain(uidOf(s0, 'b', 't.mend2'));
    expect(viewFor(s0, null).you).toBeNull();
  });
});
