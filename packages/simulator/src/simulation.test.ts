import { HERO_IDS, randomInt, seedRng, shuffle } from '@crypt-brawl/engine';
import { CATALOG } from '@crypt-brawl/game-data';
import { describe, expect, it } from 'vitest';
import { simulateMatch } from './simulate.js';

const MATCHES_PER_COUNT = 400;

describe.each([2, 3, 4])('%i-player random matches', (playerCount) => {
  it(`${MATCHES_PER_COUNT} seeded matches finish with every invariant holding after every action`, () => {
    const rng = seedRng(`ci-${playerCount}`);
    const winners = new Set<string>();
    for (let i = 0; i < MATCHES_PER_COUNT; i++) {
      const heroes = [...HERO_IDS];
      shuffle(rng, heroes);
      const result = simulateMatch({
        heroes: heroes.slice(0, playerCount),
        seed: `ci-${playerCount}-${randomInt(rng, 2 ** 31)}`,
        catalog: CATALOG,
        checkInvariants: true,
      });
      winners.add(result.winnerHero);
      expect(result.turns).toBeGreaterThan(0);
    }
    // Every hero should win at least sometimes.
    expect(winners.size).toBe(HERO_IDS.length);
  });
});

it('replays identically from the same seed', () => {
  const run = () =>
    simulateMatch({ heroes: ['ryn', 'mortis', 'sella'], seed: 'replay', catalog: CATALOG });
  expect(run()).toEqual(run());
});
