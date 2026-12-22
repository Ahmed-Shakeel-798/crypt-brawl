import type { CardDefinition, Catalog, CardId, Effect, HeroId } from '@crypt-brawl/engine';
import { HERO_IDS } from '@crypt-brawl/engine';

// Shorthand for the basic symbols (docs/CARD_CATALOG.md legend).
const strike = (amount: number): Effect => ({ type: 'STRIKE', amount });
const guard = (durability: number): Effect => ({ type: 'GUARD', durability });
const mend = (amount: number): Effect => ({ type: 'MEND', amount });
const draw = (amount: number): Effect => ({ type: 'DRAW', amount });
const surge: Effect = { type: 'SURGE' };

type CardSpec = Omit<CardDefinition, 'id' | 'heroId' | 'power'> & { power?: boolean };

function hero(heroId: HeroId, cards: Record<string, CardSpec>): CardDefinition[] {
  return Object.entries(cards).map(([slug, spec]) => ({
    ...spec,
    id: `${heroId}.${slug}`,
    heroId,
    power: spec.power ?? false,
  }));
}

const brakka = hero('brakka', {
  'iron-wall': { name: 'Iron Wall', copies: 1, effects: [guard(3)] },
  'tower-shield': { name: 'Tower Shield', copies: 2, effects: [guard(2), draw(1)] },
  'buckler-bash': { name: 'Buckler Bash', copies: 5, effects: [strike(1), guard(1)] },
  'hammer-blow': { name: 'Hammer Blow', copies: 4, effects: [strike(2)] },
  'crushing-swing': { name: 'Crushing Swing', copies: 4, effects: [strike(3)] },
  'steady-breath': { name: 'Steady Breath', copies: 2, effects: [mend(2)] },
  'rally-cry': { name: 'Rally Cry', copies: 4, effects: [strike(1), surge] },
  'war-rations': { name: 'War Rations', copies: 2, effects: [mend(1), draw(1)] },
  'hold-the-line': { name: 'Hold the Line', copies: 2, effects: [guard(1), surge] },
  'shield-slam': {
    name: 'Shield Slam',
    copies: 2,
    power: true,
    effects: [{ type: 'GUARD_SLAM', cap: 4 }],
    text: 'Deal damage to one opponent equal to the total durability of your guards (max 4). Your guards are not damaged.',
  },
  reforge: {
    name: 'Reforge',
    copies: 2,
    power: true,
    effects: [{ type: 'REPAIR_GUARDS' }, mend(1)],
    text: 'Restore all your guards to full durability. Then heal 1.',
  },
});

const sella = hero('sella', {
  firebolt: { name: 'Firebolt', copies: 6, effects: [strike(2)] },
  spark: { name: 'Spark', copies: 4, effects: [strike(1), surge] },
  scorch: { name: 'Scorch', copies: 3, effects: [strike(3)] },
  'ash-ward': { name: 'Ash Ward', copies: 3, effects: [guard(2)] },
  'smoke-veil': { name: 'Smoke Veil', copies: 3, effects: [guard(2), draw(1)] },
  'ember-study': { name: 'Ember Study', copies: 1, effects: [draw(2), surge] },
  'warm-hearth': { name: 'Warm Hearth', copies: 3, effects: [mend(2)] },
  flicker: { name: 'Flicker', copies: 1, effects: [surge, surge] },
  firestorm: {
    name: 'Firestorm',
    copies: 3,
    power: true,
    effects: [{ type: 'STRIKE_EACH_OPPONENT', amount: 1 }],
    text: 'Deal 1 damage to each opponent.',
  },
  'melt-armor': {
    name: 'Melt Armor',
    copies: 2,
    power: true,
    effects: [{ type: 'DESTROY_GUARD' }, draw(1)],
    text: 'Destroy one guard in play. Then draw a card.',
  },
  kindling: {
    name: 'Kindling',
    copies: 1,
    power: true,
    effects: [{ type: 'CYCLE_HAND', max: 3, bonus: 1 }],
    text: 'Discard up to 3 cards from your hand, then draw that many plus 1.',
  },
});

const mortis = hero('mortis', {
  'bone-spike': { name: 'Bone Spike', copies: 2, effects: [strike(2)] },
  'grave-chill': { name: 'Grave Chill', copies: 3, effects: [strike(2), draw(1)] },
  'deaths-grip': { name: "Death's Grip", copies: 2, effects: [strike(3)] },
  'bone-wall': { name: 'Bone Wall', copies: 5, effects: [guard(2)] },
  'rotting-ward': { name: 'Rotting Ward', copies: 2, effects: [guard(2), mend(1)] },
  'dark-mending': { name: 'Dark Mending', copies: 3, effects: [mend(2)] },
  'restless-dead': { name: 'Restless Dead', copies: 3, effects: [strike(1), surge] },
  whispers: { name: 'Whispers', copies: 2, effects: [draw(2), surge] },
  'life-leech': {
    name: 'Life Leech',
    copies: 3,
    power: true,
    effects: [{ type: 'LEECH', amount: 1 }, strike(1)],
    text: 'Deal 1 damage to one opponent and heal as much HP as they lost. Then deal 1 more damage to them.',
  },
  'raise-the-fallen': {
    name: 'Raise the Fallen',
    copies: 2,
    power: true,
    effects: [{ type: 'RECOVER_FROM_DISCARD', exclude: ['mortis.raise-the-fallen'] }],
    text: 'Put a card from your discard pile into your hand (not Raise the Fallen).',
  },
  'grave-pact': {
    name: 'Grave Pact',
    copies: 3,
    power: true,
    effects: [
      { type: 'STRIKE_EACH_OPPONENT', amount: 1 },
      { type: 'RANDOM_DISCARD', scope: 'each_opponent' },
    ],
    text: 'Deal 1 damage to each opponent. Then each opponent discards a random card from their hand.',
  },
});

const ryn = hero('ryn', {
  'quick-cut': { name: 'Quick Cut', copies: 3, effects: [strike(1), surge] },
  lunge: { name: 'Lunge', copies: 6, effects: [strike(2)] },
  'double-edge': { name: 'Double Edge', copies: 2, effects: [strike(3)] },
  parry: { name: 'Parry', copies: 3, effects: [guard(2)] },
  'cloak-of-winds': { name: 'Cloak of Winds', copies: 2, effects: [guard(2), surge] },
  'second-wind': { name: 'Second Wind', copies: 4, effects: [mend(1), draw(1)] },
  'scout-ahead': { name: 'Scout Ahead', copies: 2, effects: [draw(1), surge] },
  bandage: { name: 'Bandage', copies: 3, effects: [mend(2)] },
  flurry: {
    name: 'Flurry',
    copies: 2,
    power: true,
    effects: [{ type: 'STRIKE_PER_HIT', hits: 3, amount: 1 }],
    text: 'Three times: deal 1 damage to an opponent (choose each time; may differ).',
  },
  disarm: {
    name: 'Disarm',
    copies: 2,
    power: true,
    effects: [{ type: 'RANDOM_DISCARD', scope: 'chosen_opponent' }, surge],
    text: 'Choose an opponent; they discard a random card from their hand. Then play another card.',
  },
  tailwind: {
    name: 'Tailwind',
    copies: 1,
    power: true,
    effects: [surge, draw(1)],
    text: 'Play another card. Then draw a card.',
  },
});

export const CARD_LIST: readonly CardDefinition[] = [...brakka, ...sella, ...mortis, ...ryn];

export const CARDS: Readonly<Record<CardId, CardDefinition>> = Object.fromEntries(
  CARD_LIST.map((card) => [card.id, card]),
);

function buildDeck(heroId: HeroId): CardId[] {
  return CARD_LIST.filter((c) => c.heroId === heroId).flatMap((c) =>
    Array.from({ length: c.copies }, () => c.id),
  );
}

export const DECKS = Object.fromEntries(HERO_IDS.map((id) => [id, buildDeck(id)])) as Record<
  HeroId,
  CardId[]
>;

/** Everything the engine needs to run a match with the real cards. */
export const CATALOG: Catalog = { cards: CARDS, decks: DECKS };
