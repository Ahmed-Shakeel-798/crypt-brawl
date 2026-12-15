import { HERO_IDS } from '@crypt-brawl/engine';
import { describe, expect, it } from 'vitest';
import { HEROES, HERO_LIST } from './index.js';

describe('HEROES', () => {
  it('defines every hero id exactly once', () => {
    expect(HERO_LIST.map((h) => h.id).sort()).toEqual([...HERO_IDS].sort());
  });

  it('keys each hero by its own id', () => {
    for (const [key, hero] of Object.entries(HEROES)) {
      expect(hero.id).toBe(key);
    }
  });
});
