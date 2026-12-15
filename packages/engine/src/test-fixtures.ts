import type { CardDefinition, Catalog, Effect } from './cards.js';

/** Small catalog of single-purpose test cards, so engine tests don't depend on real card data. */
const specs: Record<string, readonly Effect[]> = {
  strike1: [{ type: 'STRIKE', amount: 1 }],
  strike2: [{ type: 'STRIKE', amount: 2 }],
  strike3: [{ type: 'STRIKE', amount: 3 }],
  guard1: [{ type: 'GUARD', durability: 1 }],
  guard3: [{ type: 'GUARD', durability: 3 }],
  'guard2-draw1': [
    { type: 'GUARD', durability: 2 },
    { type: 'DRAW', amount: 1 },
  ],
  mend2: [{ type: 'MEND', amount: 2 }],
  draw2: [{ type: 'DRAW', amount: 2 }],
  surge: [{ type: 'SURGE' }],
  'strike1-surge': [{ type: 'STRIKE', amount: 1 }, { type: 'SURGE' }],
  surge2: [{ type: 'SURGE' }, { type: 'SURGE' }],
  storm: [{ type: 'STRIKE_EACH_OPPONENT', amount: 1 }],
  flurry: [{ type: 'STRIKE_PER_HIT', hits: 3, amount: 1 }],
  slam: [{ type: 'GUARD_SLAM', cap: 4 }],
  repair: [{ type: 'REPAIR_GUARDS' }, { type: 'MEND', amount: 1 }],
  melt: [{ type: 'DESTROY_GUARD' }, { type: 'DRAW', amount: 1 }],
  cycle: [{ type: 'CYCLE_HAND', max: 3, bonus: 1 }],
  leech: [{ type: 'LEECH', amount: 2 }],
  recover: [{ type: 'RECOVER_FROM_DISCARD', exclude: ['t.recover'] }],
  pact: [{ type: 'RANDOM_DISCARD', scope: 'each_opponent' }],
  disarm: [{ type: 'RANDOM_DISCARD', scope: 'chosen_opponent' }, { type: 'SURGE' }],
};

const cards: CardDefinition[] = Object.entries(specs).map(([slug, effects]) => ({
  id: `t.${slug}`,
  heroId: 'brakka',
  name: slug,
  copies: 1,
  power: false,
  effects,
}));

/** Every hero gets the same 30-card deck: 10 × strike1, 10 × strike2, 10 × mend2. */
const deck = [
  ...Array<string>(10).fill('t.strike1'),
  ...Array<string>(10).fill('t.strike2'),
  ...Array<string>(10).fill('t.mend2'),
];

export const TEST_CATALOG: Catalog = {
  cards: Object.fromEntries(cards.map((c) => [c.id, c])),
  decks: { brakka: deck, sella: deck, mortis: deck, ryn: deck },
};
