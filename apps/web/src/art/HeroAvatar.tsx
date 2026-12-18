import type { HeroId } from '@crypt-brawl/engine';
import { HERO_THEME, heroName } from '../lib/cards.js';
import { heroArtOf, heroFocus } from './hero-art.js';
import { HeroEmblem } from './HeroEmblem.js';

/** Round hero picture: cropped from the hero's artwork, or the SVG emblem if there is none. */
export function HeroAvatar({
  heroId,
  className = 'size-10',
}: {
  heroId: HeroId;
  className?: string;
}) {
  const art = heroArtOf(heroId);
  const theme = HERO_THEME[heroId];
  if (!art) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-black/30 p-1.5 ${theme.text} ${className}`}
      >
        <HeroEmblem heroId={heroId} className="size-full" />
      </span>
    );
  }
  const focus = heroFocus(heroId);
  return (
    <span
      role="img"
      aria-label={heroName(heroId)}
      className={`inline-block shrink-0 rounded-full bg-stone-800 bg-no-repeat ring-2 ${theme.ring} ${className}`}
      style={{
        backgroundImage: `url(${art})`,
        backgroundSize: `${focus.zoom * 100}%`,
        backgroundPosition: `${focus.x}% ${focus.y}%`,
      }}
    />
  );
}
