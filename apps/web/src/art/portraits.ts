import type { HeroId } from '@crypt-brawl/engine';

/**
 * Optional hero portraits. Drop `brakka.webp`, `sella.webp`, `mortis.webp` or `ryn.webp`
 * (or .png / .jpg) into ./portraits and cards use them instead of the emblem.
 * Vite finds the files at build time, so missing ones cost nothing. See docs/ART.md.
 */
const files = import.meta.glob<string>('./portraits/*.{webp,png,jpg,jpeg}', {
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

export function portraitOf(heroId: HeroId): string | undefined {
  return byHero.get(heroId);
}
