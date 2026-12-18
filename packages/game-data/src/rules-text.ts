import type { CardDefinition, Effect } from '@crypt-brawl/engine';

/** The card's type line: Power for hero powers, otherwise named after its first symbol. */
export type CardType = 'Attack' | 'Guard' | 'Mend' | 'Draw' | 'Surge' | 'Power';

const TYPE_OF: Partial<Record<Effect['type'], CardType>> = {
  STRIKE: 'Attack',
  GUARD: 'Guard',
  MEND: 'Mend',
  DRAW: 'Draw',
  SURGE: 'Surge',
};

export function cardType(card: CardDefinition): CardType {
  if (card.power) return 'Power';
  return TYPE_OF[card.effects[0]!.type] ?? 'Power';
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four'];
const cards = (n: number) => (n === 1 ? 'a card' : `${n} cards`);

/** One plain-English sentence per basic symbol. */
function sentence(effect: Effect, surges: number): string | null {
  switch (effect.type) {
    case 'STRIKE':
      return `deal ${effect.amount} damage to one opponent.`;
    case 'GUARD':
      return `this card becomes a guard with ${effect.durability} durability.`;
    case 'MEND':
      return `heal ${effect.amount}.`;
    case 'DRAW':
      return `draw ${cards(effect.amount)}.`;
    case 'SURGE':
      return surges === 1
        ? 'play another card.'
        : `play ${NUMBER_WORDS[surges] ?? surges} more cards.`;
    default:
      return null;
  }
}

/**
 * Rules text for a card: a power's own text, or a sentence built from a basic card's
 * symbols in order, e.g. "Deal 1 damage to one opponent. Then play another card."
 */
export function rulesText(card: CardDefinition): string {
  if (card.power) return card.text ?? '';
  const surges = card.effects.filter((e) => e.type === 'SURGE').length;
  const parts: string[] = [];
  let surgeWritten = false;
  for (const effect of card.effects) {
    if (effect.type === 'SURGE') {
      if (surgeWritten) continue; // several surges make one sentence ("play two more cards")
      surgeWritten = true;
    }
    const text = sentence(effect, surges);
    if (text) parts.push(text);
  }
  return parts
    .map((text, i) => (i === 0 ? text : `then ${text}`))
    .map((text) => text[0]!.toUpperCase() + text.slice(1))
    .join(' ');
}
