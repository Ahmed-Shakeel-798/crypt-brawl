import type { HeroId } from '@crypt-brawl/engine';

export interface HeroDefinition {
  id: HeroId;
  name: string;
  title: string;
  style: string;
}

/** Hero roster from docs/CARD_CATALOG.md. Card lists arrive in Phase 2. */
export const HEROES: Record<HeroId, HeroDefinition> = {
  brakka: {
    id: 'brakka',
    name: 'Brakka Ironhide',
    title: 'the Iron Warden',
    style: 'Guards and endurance',
  },
  sella: {
    id: 'sella',
    name: 'Sella Cinderveil',
    title: 'the Ember Witch',
    style: 'Area damage and guard breaking',
  },
  mortis: {
    id: 'mortis',
    name: 'Mortis Vane',
    title: 'the Gravecaller',
    style: 'Drain, recursion and discard pressure',
  },
  ryn: {
    id: 'ryn',
    name: 'Ryn Quickwind',
    title: 'the Gale Duelist',
    style: 'Tempo and chained plays',
  },
};

export const HERO_LIST: readonly HeroDefinition[] = Object.values(HEROES);
