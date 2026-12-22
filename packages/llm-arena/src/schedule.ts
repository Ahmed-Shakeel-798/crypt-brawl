import { HERO_IDS, type HeroId } from '@crypt-brawl/engine';

/** Every ordered pair of different heroes: who sits in seat 0 and who in seat 1. */
export const HERO_PAIRS: ReadonlyArray<readonly [HeroId, HeroId]> = HERO_IDS.flatMap((a) =>
  HERO_IDS.filter((b) => b !== a).map((b) => [a, b] as const),
);

export interface MatchPlan {
  /** 0-based number of the match in the run. */
  index: number;
  heroes: [HeroId, HeroId];
  /** modelOrder[seat] = 0 for model A, 1 for model B. */
  modelOrder: [0 | 1, 0 | 1];
}

/**
 * Match n always gets the same heroes and seats, so a run can be stopped and resumed.
 * Over every 24 matches each hero pairing is played in both seats with each model in
 * both seats, which keeps seat, hero and model from being mixed up in the results.
 * If you pass `fixedHeroes`, only the model seats alternate.
 */
export function planMatch(index: number, fixedHeroes?: readonly [HeroId, HeroId]): MatchPlan {
  const pairCount = fixedHeroes ? 1 : HERO_PAIRS.length;
  const heroes = fixedHeroes ?? HERO_PAIRS[index % pairCount]!;
  const modelAInSeat0 = Math.floor(index / pairCount) % 2 === 0;
  return {
    index,
    heroes: [heroes[0], heroes[1]],
    modelOrder: modelAInSeat0 ? [0, 1] : [1, 0],
  };
}
