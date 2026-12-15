import { HERO_IDS, RULES, type Effect } from '@crypt-brawl/engine';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD_LIST, CARDS, DECKS } from './index.js';

/** Rows of the per-hero tables in docs/CARD_CATALOG.md: | `id` | Name | copies | symbols | */
function catalogRows() {
  const markdown = readFileSync(new URL('../../../docs/CARD_CATALOG.md', import.meta.url), 'utf8');
  return markdown
    .split('\n')
    .filter((line) => /^\| `[a-z]+\.[a-z-]+`/.test(line))
    .map((line) => {
      const [id, name, copies, symbols] = line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim());
      return {
        id: id!.replaceAll('`', ''),
        name: name!,
        copies: Number(copies),
        symbols: symbols!.replaceAll('️', ''),
      };
    });
}

/** Renders basic-symbol effects the way the catalog writes them, e.g. "⚔ 1, ⚡". */
function renderSymbols(effects: readonly Effect[]): string {
  return effects
    .map((e) => {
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
          return `?${e.type}`;
      }
    })
    .join(', ');
}

describe('card data', () => {
  it(`gives every hero a ${RULES.deckSize}-card deck`, () => {
    for (const heroId of HERO_IDS) expect(DECKS[heroId]).toHaveLength(RULES.deckSize);
  });

  it('uses unique card ids that match their hero', () => {
    expect(new Set(CARD_LIST.map((c) => c.id)).size).toBe(CARD_LIST.length);
    for (const card of CARD_LIST) expect(card.id.startsWith(`${card.heroId}.`)).toBe(true);
  });

  it('gives every power card rules text', () => {
    for (const card of CARD_LIST.filter((c) => c.power)) expect(card.text).toBeTruthy();
  });
});

describe('docs/CARD_CATALOG.md', () => {
  const rows = catalogRows();

  it('lists exactly the cards in the data', () => {
    expect(rows.map((r) => r.id).sort()).toEqual(CARD_LIST.map((c) => c.id).sort());
  });

  it.each(rows)('$id matches name, copies and symbols', (row) => {
    const card = CARDS[row.id]!;
    expect(card.name).toBe(row.name);
    expect(card.copies).toBe(row.copies);
    if (row.symbols.startsWith('★')) {
      expect(card.power).toBe(true);
    } else {
      expect(card.power).toBe(false);
      expect(renderSymbols(card.effects)).toBe(row.symbols);
    }
  });
});
