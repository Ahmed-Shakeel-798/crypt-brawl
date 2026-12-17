import type { HeroId } from '@crypt-brawl/engine';
import type { ReactNode } from 'react';

/**
 * Simple emblem for each hero, drawn in the current text colour. Placeholder art that
 * stays crisp at any size; a portrait (see ./portraits) replaces it on cards when present.
 */
const EMBLEMS: Record<HeroId, { label: string; art: ReactNode }> = {
  // Shield and hammer: the Iron Warden.
  brakka: {
    label: 'Shield and hammer',
    art: (
      <>
        <path
          d="M32 5 53 11v18c0 14-9 24-21 30C20 53 11 43 11 29V11Z"
          fill="currentColor"
          fillOpacity=".22"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <rect x="20" y="16" width="24" height="10" rx="2" fill="currentColor" />
        <rect x="29.5" y="25" width="5" height="25" rx="2" fill="currentColor" />
      </>
    ),
  },
  // Flame: the Ember Witch.
  sella: {
    label: 'Flame',
    art: (
      <>
        <path
          d="M32 4c2 9 9 14 13 21 4 7 4 15 0 22-3 6-8 10-13 11-5-1-10-5-13-11-4-7-3-15 1-21 2 4 5 6 7 6-3-8-1-19 5-28Z"
          fill="currentColor"
        />
        <path
          d="M32 30c3 5 7 8 7 14 0 5-3 9-7 10-4-1-7-5-7-10 0-4 3-7 4-10 1 2 2 3 3 3-1-3 0-5 0-7Z"
          fill="#000"
          fillOpacity=".4"
        />
      </>
    ),
  },
  // Skull: the Gravecaller.
  mortis: {
    label: 'Skull',
    art: (
      <>
        <path
          fillRule="evenodd"
          fill="currentColor"
          d="M32 6C19 6 10 15 10 28c0 8 4 14 10 17v9h24v-9c6-3 10-9 10-17C54 15 45 6 32 6ZM16 28a6 6 0 1 0 12 0 6 6 0 1 0-12 0Zm20 0a6 6 0 1 0 12 0 6 6 0 1 0-12 0Zm-4 7-4 7h8Z"
        />
        <path d="M26 47v7m6-7v7m6-7v7" stroke="#000" strokeOpacity=".45" strokeWidth="2" />
      </>
    ),
  },
  // Gust of wind and a dagger: the Gale Duelist.
  ryn: {
    label: 'Wind and dagger',
    art: (
      <>
        <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".7">
          <path d="M4 18c8-5 16 1 24-3 4-2 5-7 1-8" />
          <path d="M6 30c7-4 12 1 18-2" />
          <path d="M8 52c6-3 10 0 15-3" />
        </g>
        <path d="M54 6 58 10 30 40l-6-6Z" fill="currentColor" />
        <path d="M18 32 32 46" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        <path d="M22 44 12 54" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
      </>
    ),
  },
};

export function HeroEmblem({ heroId, className = '' }: { heroId: HeroId; className?: string }) {
  const { label, art } = EMBLEMS[heroId];
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={label}>
      {art}
    </svg>
  );
}
