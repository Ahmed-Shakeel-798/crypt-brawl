import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('socket.io-client', () => ({
  io: () => ({ on: () => {}, timeout: () => ({ emitWithAck: async () => ({ ok: true }) }) }),
}));
const { useStore } = await import('../store.js');
const { ZoomOverlay } = await import('./ZoomOverlay.js');

describe('ZoomOverlay', () => {
  beforeEach(() => act(() => useStore.setState({ zoomCardId: null })));

  it('shows the card full size with its rules, and closes with Escape', () => {
    render(<ZoomOverlay />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    act(() => useStore.getState().zoomCard('brakka.shield-slam'));
    const dialog = screen.getByRole('dialog', { name: 'Shield Slam' });
    expect(dialog).toHaveTextContent('Deal damage to one opponent equal to the total durability');
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes when tapping outside the card, but not on the card', () => {
    render(<ZoomOverlay />);
    act(() => useStore.getState().zoomCard('ryn.lunge'));
    fireEvent.click(screen.getByRole('group', { name: 'Lunge' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('dialog'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
