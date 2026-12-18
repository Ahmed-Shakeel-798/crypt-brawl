import { CARD_LIST } from '@crypt-brawl/game-data';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// These tests cover the SVG layout, whichever hero artwork files exist; the artwork layout
// is tested in art/hero-art.test.tsx.
vi.mock('../art/hero-art.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  heroArtOf: () => undefined,
}));

const { Gallery } = await import('../screens/Gallery.js');
const { CardFace } = await import('./CardFace.js');

describe('CardFace', () => {
  it('shows the name and each symbol with a readable label', () => {
    render(<CardFace cardId="brakka.buckler-bash" />);
    expect(screen.getByText('Buckler Bash')).toBeInTheDocument();
    expect(screen.getByLabelText('Strike 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Guard 1')).toBeInTheDocument();
  });

  it('labels a surge without a number', () => {
    render(<CardFace cardId="sella.flicker" />);
    expect(screen.getAllByLabelText('Surge')).toHaveLength(2);
  });

  it('shows power text with its symbols drawn as icons', () => {
    render(<CardFace cardId="sella.melt-armor" />);
    expect(screen.getByText(/Destroy one guard in play/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Draw' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Power' })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('📜');
  });

  it('shows the hero emblem when the hero has no artwork', () => {
    render(<CardFace cardId="mortis.bone-spike" />);
    expect(screen.getByRole('img', { name: 'Skull' })).toBeInTheDocument();
  });

  it('is a labelled button when it can be clicked', () => {
    const onClick = vi.fn();
    render(<CardFace cardId="ryn.lunge" onClick={onClick} label="Select Lunge" />);
    screen.getByRole('button', { name: 'Select Lunge' }).click();
    expect(onClick).toHaveBeenCalled();
  });
});

describe('Gallery', () => {
  it('shows every card once, grouped by hero, with copy counts', () => {
    render(<Gallery />);
    for (const card of CARD_LIST) expect(screen.getByText(card.name)).toBeInTheDocument();
    const ryn = screen.getByRole('region', { name: /Ryn Quickwind/ });
    expect(within(ryn).getByText(/30 cards/)).toBeInTheDocument();
  });
});
