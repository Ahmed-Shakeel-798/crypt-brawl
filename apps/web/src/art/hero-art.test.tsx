import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type * as HeroArt from './hero-art.js';

// Pretend Brakka has artwork and the others don't.
vi.mock('./hero-art.js', async (importOriginal) => {
  const real = await importOriginal<typeof HeroArt>();
  return {
    ...real,
    heroArtOf: (heroId: string) => (heroId === 'brakka' ? '/art/brakka.webp' : undefined),
  };
});

const { CardFace } = await import('../components/CardFace.js');
const { HeroAvatar } = await import('./HeroAvatar.js');

describe('hero artwork', () => {
  it('draws a card over its hero artwork, with symbols and the game name on top', () => {
    const { container } = render(<CardFace cardId="brakka.hammer-blow" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/art/brakka.webp');
    expect(screen.getByText('Hammer Blow')).toBeInTheDocument();
    expect(screen.getByLabelText('Strike 2')).toBeInTheDocument();
    expect(screen.getByText('Crypt Brawl')).toBeInTheDocument();
  });

  it('keeps the SVG design for heroes without artwork', () => {
    const { container } = render(<CardFace cardId="sella.firebolt" />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'Flame' })).toBeInTheDocument();
    expect(screen.getByText('Crypt Brawl')).toBeInTheDocument();
  });

  it('crops avatars from the artwork, or falls back to the emblem', () => {
    render(
      <>
        <HeroAvatar heroId="brakka" />
        <HeroAvatar heroId="mortis" />
      </>,
    );
    const brakka = screen.getByRole('img', { name: 'Brakka Ironhide' });
    expect(brakka.style.backgroundImage).toContain('/art/brakka.webp');
    expect(screen.getByRole('img', { name: 'Skull' })).toBeInTheDocument();
  });
});
