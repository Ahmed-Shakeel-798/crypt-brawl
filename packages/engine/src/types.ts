/** Stable hero identifiers (see docs/CARD_CATALOG.md). */
export const HERO_IDS = ['brakka', 'sella', 'mortis', 'ryn'] as const;
export type HeroId = (typeof HERO_IDS)[number];

export function isHeroId(value: string): value is HeroId {
  return (HERO_IDS as readonly string[]).includes(value);
}
