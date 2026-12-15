/**
 * docs/GAME_RULES.md §14 "Example play", played with the real cards.
 * Each test follows its scenario step by step.
 */
import { applyAction, type GameState } from '@crypt-brawl/engine';
import {
  buildState,
  cardsIn,
  guardsOf,
  play,
  player,
  uidOf,
  type PlayerSpec,
} from '@crypt-brawl/engine/testing';
import { CATALOG } from '@crypt-brawl/game-data';
import { describe, expect, it } from 'vitest';

const C = CATALOG;
const pile = (n: number) => Array<string>(n).fill('brakka.hammer-blow');
const hp = (s: GameState, id: string) => player(s, id).hp;

type Spec = Omit<PlayerSpec, 'id' | 'heroId'>;
const brakka = (spec: Spec = {}): PlayerSpec => ({
  id: 'brakka',
  heroId: 'brakka',
  drawPile: pile(5),
  ...spec,
});
const sella = (spec: Spec = {}): PlayerSpec => ({
  id: 'sella',
  heroId: 'sella',
  drawPile: pile(5),
  ...spec,
});
const mortis = (spec: Spec = {}): PlayerSpec => ({
  id: 'mortis',
  heroId: 'mortis',
  drawPile: pile(5),
  ...spec,
});
const ryn = (spec: Spec = {}): PlayerSpec => ({
  id: 'ryn',
  heroId: 'ryn',
  drawPile: pile(5),
  ...spec,
});

describe('§14 Example play', () => {
  it('Scenario 1 — a first turn with Surge', () => {
    let s = buildState(
      {
        players: [
          brakka({ hand: pile(3) }),
          sella({
            hand: ['sella.spark', 'sella.firebolt', 'sella.ember-study', 'sella.warm-hearth'],
          }),
          ryn({ hand: pile(3) }),
        ],
        active: 'sella',
      },
      C,
    );
    s = play(s, C, 'sella', 'sella.spark', { target: 'ryn' }).state;
    expect(hp(s, 'ryn')).toBe(9);
    expect(s).toMatchObject({ activePlayerId: 'sella', playsRemaining: 1 });

    s = play(s, C, 'sella', 'sella.firebolt', { target: 'brakka' }).state;
    expect(hp(s, 'brakka')).toBe(8);
    expect(s.activePlayerId).toBe('ryn');
    expect(cardsIn(s, 'sella', 'hand')).toEqual(['sella.ember-study', 'sella.warm-hearth']);
  });

  it('Scenario 2 — chaining Surges until the hand runs out', () => {
    let s = buildState(
      {
        players: [
          brakka({ hp: 8, hand: pile(3) }),
          sella({ hand: ['sella.ember-study', 'sella.warm-hearth'] }),
          ryn({
            hand: ['ryn.quick-cut', 'ryn.quick-cut', 'ryn.disarm'],
            drawPile: ['ryn.lunge', 'ryn.bandage', ...pile(5)],
          }),
        ],
        active: 'ryn',
      },
      C,
    );
    s = play(s, C, 'ryn', 'ryn.quick-cut', { target: 'sella' }).state;
    expect(hp(s, 'sella')).toBe(9);
    s = play(s, C, 'ryn', 'ryn.quick-cut', { target: 'brakka' }).state;
    expect(hp(s, 'brakka')).toBe(7);
    s = play(s, C, 'ryn', 'ryn.disarm', { target: 'sella' }).state;
    expect(player(s, 'sella').hand).toHaveLength(1);
    expect(player(s, 'sella').discardPile).toHaveLength(1);
    expect(cardsIn(s, 'ryn', 'hand')).toEqual(['ryn.lunge', 'ryn.bandage']); // R-6.1 refill
    expect(s.playsRemaining).toBe(1);

    s = play(s, C, 'ryn', 'ryn.lunge', { target: 'brakka' }).state;
    expect(hp(s, 'brakka')).toBe(5);
    expect(s.activePlayerId).toBe('brakka');
    expect(cardsIn(s, 'ryn', 'hand')).toEqual(['ryn.bandage']);
  });

  it('Scenario 3 — guards absorb damage and it carries over', () => {
    let s = buildState(
      {
        players: [
          brakka({
            hp: 6,
            hand: pile(3),
            guards: [
              ['brakka.hold-the-line', 1],
              ['brakka.iron-wall', 3],
            ],
          }),
          sella({ hand: ['sella.scorch', 'sella.warm-hearth'] }),
          ryn({ hand: ['ryn.lunge'] }),
        ],
        active: 'sella',
      },
      C,
    );
    s = play(s, C, 'sella', 'sella.scorch', { target: 'brakka' }).state;
    expect(guardsOf(s, 'brakka')).toEqual([['brakka.iron-wall', 1]]);
    expect(cardsIn(s, 'brakka', 'discardPile')).toEqual(['brakka.hold-the-line']);
    expect(hp(s, 'brakka')).toBe(6);

    expect(s.activePlayerId).toBe('ryn');
    s = play(s, C, 'ryn', 'ryn.lunge', { target: 'brakka' }).state;
    expect(guardsOf(s, 'brakka')).toEqual([]);
    expect(hp(s, 'brakka')).toBe(5);
  });

  it.each([
    { name: 'unguarded Sella', target: sella({ hp: 7, hand: pile(1) }), targetHp: 5, mortisHp: 7 },
    {
      name: 'Brakka behind Iron Wall (1)',
      target: brakka({ hp: 5, hand: pile(1), guards: [['brakka.iron-wall', 1]] }),
      targetHp: 4,
      mortisHp: 6,
    },
    {
      name: 'Ryn behind Cloak of Winds (2)',
      target: ryn({ hp: 9, hand: pile(1), guards: [['ryn.cloak-of-winds', 2]] }),
      targetHp: 9,
      mortisHp: 5,
    },
  ])('Scenario 4 — Life Leech against $name', ({ target, targetHp, mortisHp }) => {
    let s = buildState({ players: [mortis({ hp: 5, hand: ['mortis.life-leech'] }), target] }, C);
    s = play(s, C, 'mortis', 'mortis.life-leech', { target: target.id }).state;
    expect(hp(s, target.id)).toBe(targetHp);
    expect(hp(s, 'mortis')).toBe(mortisHp);
  });

  it('Scenario 5 — Shield Slam uses your own guards, capped at 4', () => {
    const slam = (guards: Array<[string, number]>, rynGuards: Array<[string, number]>) => {
      const s = buildState(
        {
          players: [
            brakka({ hand: ['brakka.shield-slam'], guards }),
            ryn({ hand: pile(1), guards: rynGuards }),
          ],
        },
        C,
      );
      return play(s, C, 'brakka', 'brakka.shield-slam', { target: 'ryn' }).state;
    };
    const s = slam(
      [
        ['brakka.iron-wall', 2],
        ['brakka.tower-shield', 2],
      ],
      [['ryn.parry', 1]],
    );
    expect(hp(s, 'ryn')).toBe(7);
    expect(guardsOf(s, 'ryn')).toEqual([]);
    expect(guardsOf(s, 'brakka')).toEqual([
      ['brakka.iron-wall', 2],
      ['brakka.tower-shield', 2],
    ]);

    const capped = slam(
      [
        ['brakka.iron-wall', 3],
        ['brakka.iron-wall', 3],
      ],
      [],
    );
    expect(hp(capped, 'ryn')).toBe(6);
  });

  it('Scenario 6 — Grave Pact, random discards and refills', () => {
    let s = buildState(
      {
        players: [
          mortis({ hand: ['mortis.grave-pact', 'mortis.whispers'] }),
          ryn({ hand: ['ryn.lunge', 'ryn.parry', 'ryn.bandage'], guards: [['ryn.parry', 2]] }),
          sella({ hand: ['sella.ember-study'] }),
        ],
      },
      C,
    );
    const { state, events } = play(s, C, 'mortis', 'mortis.grave-pact');
    s = state;
    expect(hp(s, 'sella')).toBe(9);
    expect(hp(s, 'ryn')).toBe(10);
    expect(guardsOf(s, 'ryn')).toEqual([['ryn.parry', 1]]);
    expect(cardsIn(s, 'sella', 'discardPile')).toEqual(['sella.ember-study']);
    expect(player(s, 'ryn').discardPile).toHaveLength(1);
    expect(events.filter((e) => e.type === 'CARD_DISCARDED')).toHaveLength(2);
    // Sella refilled on Mortis's turn; Ryn kept 2 and then drew 1 for his own turn.
    expect(events).toContainEqual({
      type: 'CARDS_DRAWN',
      playerId: 'sella',
      count: 2,
      reason: 'refill',
    });
    expect(player(s, 'sella').hand).toHaveLength(2);
    expect(s.activePlayerId).toBe('ryn');
    expect(player(s, 'ryn').hand).toHaveLength(3);
  });

  it('Scenario 7 — running out of cards reshuffles the discard pile, not guards', () => {
    let s = buildState(
      {
        players: [
          ryn({
            hand: ['ryn.quick-cut'],
            drawPile: ['ryn.lunge'],
            discardPile: Array<string>(12).fill('ryn.bandage'),
            guards: [['ryn.parry', 2]],
          }),
          sella({ hand: pile(1) }),
        ],
      },
      C,
    );
    const { state, events } = play(s, C, 'ryn', 'ryn.quick-cut', { target: 'sella' });
    s = state;
    // Quick Cut is discarded before the refill, so 12 + 1 cards are reshuffled.
    expect(events).toContainEqual({ type: 'DECK_RESHUFFLED', playerId: 'ryn', count: 13 });
    expect(player(s, 'ryn').hand).toHaveLength(2);
    expect(player(s, 'ryn').hand[0]?.cardId).toBe('ryn.lunge');
    expect(player(s, 'ryn').drawPile).toHaveLength(12);
    expect(guardsOf(s, 'ryn')).toEqual([['ryn.parry', 2]]);
    expect(s).toMatchObject({ activePlayerId: 'ryn', playsRemaining: 1 });
  });

  describe('Scenario 8 — knockouts and an immediate win', () => {
    const start = () =>
      buildState(
        {
          players: [
            brakka({ hp: 1, hand: pile(1) }),
            sella({ hp: 4, hand: ['sella.spark', 'sella.firestorm'] }),
            ryn({ hp: 1, hand: pile(1), guards: [['ryn.parry', 1]] }),
          ],
          active: 'sella',
        },
        C,
      );

    it('Spark then Firestorm wins', () => {
      let s = play(start(), C, 'sella', 'sella.spark', { target: 'ryn' }).state;
      expect(guardsOf(s, 'ryn')).toEqual([]);
      expect(hp(s, 'ryn')).toBe(1);
      const { state, events } = play(s, C, 'sella', 'sella.firestorm');
      s = state;
      expect(player(s, 'brakka').knockedOut).toBe(true);
      expect(player(s, 'ryn').knockedOut).toBe(true);
      expect(s).toMatchObject({ status: 'finished', winnerId: 'sella' });
      expect(events.at(-1)).toEqual({ type: 'GAME_FINISHED', winnerId: 'sella' });
    });

    it('Firestorm first leaves Ryn alive — order matters', () => {
      const s = play(start(), C, 'sella', 'sella.firestorm').state;
      expect(player(s, 'brakka').knockedOut).toBe(true);
      expect(hp(s, 'ryn')).toBe(1);
      expect(s.status).toBe('playing');
      expect(s.activePlayerId).toBe('ryn');
    });
  });

  it('Scenario 9 — Melt Armor and Kindling', () => {
    let s = buildState(
      {
        players: [
          brakka({
            hand: pile(3),
            guards: [
              ['brakka.iron-wall', 3],
              ['brakka.buckler-bash', 1],
            ],
          }),
          sella({ hand: ['sella.melt-armor', 'sella.scorch'] }),
        ],
        active: 'sella',
      },
      C,
    );
    const ironWall = uidOf(s, 'brakka', 'brakka.iron-wall', 'guards');
    s = play(s, C, 'sella', 'sella.melt-armor', { guardUid: ironWall }).state;
    expect(guardsOf(s, 'brakka')).toEqual([['brakka.buckler-bash', 1]]);
    expect(player(s, 'sella').hand).toHaveLength(2); // Scorch + 1 drawn
    expect(s.activePlayerId).toBe('brakka');

    let k = buildState(
      {
        players: [
          sella({
            hand: [
              'sella.kindling',
              'sella.scorch',
              'sella.ash-ward',
              'sella.warm-hearth',
              'sella.spark',
            ],
            drawPile: ['sella.firebolt', 'sella.firebolt', 'sella.firestorm', ...pile(3)],
          }),
          brakka({ hand: pile(1) }),
        ],
      },
      C,
    );
    k = play(k, C, 'sella', 'sella.kindling', {
      discardUids: [uidOf(k, 'sella', 'sella.ash-ward'), uidOf(k, 'sella', 'sella.warm-hearth')],
    }).state;
    expect(cardsIn(k, 'sella', 'hand')).toEqual([
      'sella.scorch',
      'sella.spark',
      'sella.firebolt',
      'sella.firebolt',
      'sella.firestorm',
    ]);
  });

  it('Scenario 10 — a forfeit knocks the player out and passes their turn', () => {
    const s = buildState(
      {
        players: [brakka({ hand: pile(1) }), sella({ hand: pile(1) }), ryn({ hand: pile(1) })],
        active: 'ryn',
      },
      C,
    );
    const result = applyAction(s, { type: 'FORFEIT', playerId: 'ryn', reason: 'disconnected' }, C);
    if (!result.ok) throw new Error(result.error.message);
    expect(player(result.state, 'ryn')).toMatchObject({ knockedOut: true, guards: [], hand: [] });
    expect(result.state.activePlayerId).toBe('brakka');
  });
});
