import type { CardDefinition, Effect, HeroId } from '@crypt-brawl/engine';
import { CATALOG, HEROES } from '@crypt-brawl/game-data';

export function cardDef(cardId: string): CardDefinition {
  const def = CATALOG.cards[cardId];
  if (!def) throw new Error(`Unknown card ${cardId}`);
  return def;
}

/** The basic symbols as shown on cards, e.g. ["⚔ 2", "⚡"]. Powers return []. */
export function symbolsOf(card: CardDefinition): string[] {
  if (card.power) return [];
  return card.effects.map((e: Effect) => {
    switch (e.type) {
      case 'STRIKE':
        return `⚔ ${e.amount}`;
      case 'GUARD':
        return `🛡 ${e.durability}`;
      case 'MEND':
        return `✚ ${e.amount}`;
      case 'DRAW':
        return `📜 ${e.amount}`;
      case 'SURGE':
        return '⚡';
      default:
        return '★';
    }
  });
}

/** Short text for a card: its symbols, or its power text. */
export function describeCard(cardId: string): string {
  const card = cardDef(cardId);
  return card.power ? `★ ${card.text ?? ''}` : symbolsOf(card).join(', ');
}

export interface SymbolPart {
  kind: 'strike' | 'guard' | 'mend' | 'draw' | 'surge';
  amount?: number;
}

/** A basic card's symbols as icon + number pairs (for drawing cards). Powers return []. */
export function symbolParts(card: CardDefinition): SymbolPart[] {
  if (card.power) return [];
  return card.effects.flatMap((e): SymbolPart[] => {
    switch (e.type) {
      case 'STRIKE':
        return [{ kind: 'strike', amount: e.amount }];
      case 'GUARD':
        return [{ kind: 'guard', amount: e.durability }];
      case 'MEND':
        return [{ kind: 'mend', amount: e.amount }];
      case 'DRAW':
        return [{ kind: 'draw', amount: e.amount }];
      case 'SURGE':
        return [{ kind: 'surge' }];
      default:
        return [];
    }
  });
}

export const heroName = (heroId: HeroId) => HEROES[heroId].name;
export const heroShortName = (heroId: HeroId) => HEROES[heroId].name.split(' ')[0]!;

/** Colour theme per hero (Tailwind classes). Placeholder until real artwork exists. */
export const HERO_THEME: Record<
  HeroId,
  { ring: string; bg: string; text: string; accent: string }
> = {
  brakka: {
    ring: 'ring-amber-400',
    bg: 'from-amber-900/80 to-stone-900',
    text: 'text-amber-300',
    accent: 'bg-amber-400',
  },
  sella: {
    ring: 'ring-orange-500',
    bg: 'from-red-900/80 to-stone-900',
    text: 'text-orange-300',
    accent: 'bg-orange-500',
  },
  mortis: {
    ring: 'ring-violet-400',
    bg: 'from-violet-900/80 to-stone-900',
    text: 'text-violet-300',
    accent: 'bg-violet-400',
  },
  ryn: {
    ring: 'ring-sky-400',
    bg: 'from-sky-900/80 to-stone-900',
    text: 'text-sky-300',
    accent: 'bg-sky-400',
  },
};
