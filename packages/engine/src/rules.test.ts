import { describe, expect, it } from 'vitest';
import { HERO_IDS, isHeroId, RULES } from './index.js';

describe('RULES', () => {
  it('matches the numbers in GAME_RULES.md', () => {
    expect(RULES).toMatchObject({
      minPlayers: 2,
      maxPlayers: 4,
      startingHp: 10,
      maxHp: 10,
      openingHandSize: 3,
      emptyHandRefill: 2,
      deckSize: 30,
      forfeitTimeoutMs: 60_000,
    });
  });

  it('has enough heroes for a full table', () => {
    expect(HERO_IDS.length).toBeGreaterThanOrEqual(RULES.maxPlayers);
  });
});

describe('isHeroId', () => {
  it('accepts known heroes and rejects others', () => {
    expect(isHeroId('ryn')).toBe(true);
    expect(isHeroId('gandalf')).toBe(false);
  });
});
