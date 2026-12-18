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
const { CardFace, RulesText } = await import('./CardFace.js');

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

  it('shows the type line and a plain-English rule built from the symbols', () => {
    render(<CardFace cardId="brakka.rally-cry" />);
    expect(screen.getByText('Attack')).toBeInTheDocument();
    expect(
      screen.getByText('Deal 1 damage to one opponent. Then play another card.'),
    ).toBeInTheDocument();
  });

  it("shows a power card's rules with a power badge", () => {
    render(<CardFace cardId="sella.melt-armor" />);
    expect(screen.getByText('Destroy one guard in play. Then draw a card.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Power' })).toBeInTheDocument();
  });

  it('draws symbol characters in text as icons', () => {
    render(<RulesText text="⚔ 2, ⚡" />);
    expect(screen.getByRole('img', { name: 'Strike' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Surge' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/[⚔⚡]/u);
  });

  it('ignores taps on a disabled card but it can still be read', () => {
    const onClick = vi.fn();
    render(<CardFace cardId="ryn.lunge" onClick={onClick} disabled label="Select Lunge" />);
    const card = screen.getByRole('button', { name: 'Select Lunge' });
    expect(card).toHaveAttribute('aria-disabled', 'true');
    card.click();
    expect(onClick).not.toHaveBeenCalled();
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
