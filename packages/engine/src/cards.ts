import type { HeroId } from './types.js';

/** Stable card definition id, e.g. `brakka.iron-wall`. */
export type CardId = string;

/**
 * The effect primitives from docs/CARD_CATALOG.md. A card's effects resolve in order.
 * Basic symbols: STRIKE ⚔, GUARD 🛡, MEND ✚, DRAW 📜, SURGE ⚡. The rest are hero powers.
 */
export type Effect =
  | { type: 'STRIKE'; amount: number }
  | { type: 'GUARD'; durability: number }
  | { type: 'MEND'; amount: number }
  | { type: 'DRAW'; amount: number }
  | { type: 'SURGE' }
  | { type: 'STRIKE_EACH_OPPONENT'; amount: number }
  | { type: 'STRIKE_PER_HIT'; hits: number; amount: number }
  | { type: 'GUARD_SLAM'; cap: number }
  | { type: 'REPAIR_GUARDS' }
  | { type: 'DESTROY_GUARD' }
  | { type: 'CYCLE_HAND'; max: number; bonus: number }
  | { type: 'LEECH'; amount: number }
  | { type: 'RECOVER_FROM_DISCARD'; exclude: readonly CardId[] }
  | { type: 'RANDOM_DISCARD'; scope: 'each_opponent' | 'chosen_opponent' };

export type EffectType = Effect['type'];

export interface CardDefinition {
  id: CardId;
  heroId: HeroId;
  name: string;
  copies: number;
  /** True for ★ hero-power cards. */
  power: boolean;
  effects: readonly Effect[];
  /** Rules text for power cards, shown in the UI. */
  text?: string;
}

export interface Catalog {
  cards: Readonly<Record<CardId, CardDefinition>>;
  /** Each hero's full deck: one entry per physical card (copies expanded). */
  decks: Readonly<Record<HeroId, readonly CardId[]>>;
}

/** Durability of the guard this card becomes, or null if it is not a guard card. */
export function guardDurability(card: CardDefinition): number | null {
  for (const effect of card.effects) {
    if (effect.type === 'GUARD') return effect.durability;
  }
  return null;
}

/** What a player must (or may) choose when playing a card. */
export interface CardNeeds {
  /** One opponent, used by every Strike, Life Leech, Shield Slam and chosen-opponent discards. */
  target: boolean;
  /** Separate opponent per hit (Flurry); 0 if not used. */
  hits: number;
  /** May pick any guard in play to destroy (optional). */
  guard: boolean;
  /** May discard up to this many cards from hand; 0 if not used. */
  discardUpTo: number;
  /** May pick a card from own discard pile (optional). */
  recover: boolean;
  /** Card ids that cannot be recovered. */
  recoverExclude: readonly CardId[];
}

export function cardNeeds(card: CardDefinition): CardNeeds {
  const needs: CardNeeds = {
    target: false,
    hits: 0,
    guard: false,
    discardUpTo: 0,
    recover: false,
    recoverExclude: [],
  };
  for (const effect of card.effects) {
    switch (effect.type) {
      case 'STRIKE':
      case 'LEECH':
      case 'GUARD_SLAM':
        needs.target = true;
        break;
      case 'RANDOM_DISCARD':
        if (effect.scope === 'chosen_opponent') needs.target = true;
        break;
      case 'STRIKE_PER_HIT':
        needs.hits += effect.hits;
        break;
      case 'DESTROY_GUARD':
        needs.guard = true;
        break;
      case 'CYCLE_HAND':
        needs.discardUpTo = Math.max(needs.discardUpTo, effect.max);
        break;
      case 'RECOVER_FROM_DISCARD':
        needs.recover = true;
        needs.recoverExclude = [...needs.recoverExclude, ...effect.exclude];
        break;
      default:
        break;
    }
  }
  return needs;
}
