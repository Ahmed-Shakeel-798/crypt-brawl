import type { HeroId } from '@crypt-brawl/engine';

/**
 * Optional full-card artwork per hero. Drop `brakka.webp`, `sella.webp`, `mortis.webp` or
 * `ryn.webp` (or .png / .jpg) into ./heroes: that hero's cards use it as their background,
 * and avatars are cropped from it. Vite finds the files at build time, so missing ones cost
 * nothing. See docs/ART.md for size, composition and prompts.
 */
const files = import.meta.glob<string>('./heroes/*.{webp,png,jpg,jpeg}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const byHero = new Map<string, string>();
for (const [path, url] of Object.entries(files)) {
  const name = path
    .split('/')
    .pop()!
    .replace(/\.[a-z]+$/, '');
  byHero.set(name, url);
}

export function heroArtOf(heroId: HeroId): string | undefined {
  return byHero.get(heroId);
}

/**
 * Where to centre round avatars on each hero's artwork, and how far to zoom. `x`/`y` are CSS
 * background-position percentages (with zoom 3.2 on a 5:7 image, y 13% centres the avatar
 * about 21% down the image). Adjust if a new image puts the face somewhere else.
 */
export interface Focus {
  x: number;
  y: number;
  zoom: number;
}
const DEFAULT_FOCUS: Focus = { x: 50, y: 14, zoom: 3.2 };
const FOCUS: Partial<Record<HeroId, Focus>> = {
  brakka: { x: 51, y: 13, zoom: 3.2 },
  sella: { x: 53, y: 9, zoom: 3.2 },
  mortis: { x: 54, y: 15, zoom: 3.2 },
  ryn: { x: 47, y: 11, zoom: 3.2 },
};

export function heroFocus(heroId: HeroId): Focus {
  return FOCUS[heroId] ?? DEFAULT_FOCUS;
}
