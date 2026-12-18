import { describe, expect, it } from 'vitest';
import { CARD_LIST, CARDS } from './cards.js';
import { cardType, rulesText } from './rules-text.js';

const text = (id: string) => rulesText(CARDS[id]!);

describe('rulesText', () => {
  it.each([
    ['brakka.hammer-blow', 'Deal 2 damage to one opponent.'],
    ['brakka.rally-cry', 'Deal 1 damage to one opponent. Then play another card.'],
    [
      'brakka.buckler-bash',
      'Deal 1 damage to one opponent. Then this card becomes a guard with 1 durability.',
    ],
    ['brakka.tower-shield', 'This card becomes a guard with 2 durability. Then draw a card.'],
    ['brakka.steady-breath', 'Heal 2.'],
    ['sella.ember-study', 'Draw 2 cards. Then play another card.'],
    ['sella.flicker', 'Play two more cards.'],
    ['mortis.rotting-ward', 'This card becomes a guard with 1 durability. Then heal 1.'],
  ])('%s → %s', (id, expected) => {
    expect(text(id)).toBe(expected);
  });

  it("uses a power card's own text", () => {
    expect(text('brakka.shield-slam')).toBe(CARDS['brakka.shield-slam']!.text);
  });

  it('gives every card text that fits the card (the longest is a power)', () => {
    for (const card of CARD_LIST) {
      expect(rulesText(card).length, card.id).toBeGreaterThan(5);
      expect(rulesText(card).length, card.id).toBeLessThanOrEqual(115);
    }
  });
});

describe('cardType', () => {
  it.each([
    ['brakka.hammer-blow', 'Attack'],
    ['brakka.iron-wall', 'Guard'],
    ['brakka.steady-breath', 'Mend'],
    ['sella.ember-study', 'Draw'],
    ['sella.flicker', 'Surge'],
    ['ryn.flurry', 'Power'],
  ])('%s is %s', (id, type) => {
    expect(cardType(CARDS[id]!)).toBe(type);
  });
});
