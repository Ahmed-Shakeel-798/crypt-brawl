import { HERO_LIST } from '@crypt-brawl/game-data';
import { PROTOCOL_VERSION, ServerEvents } from '@crypt-brawl/shared';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.js';

type Handler = (payload?: unknown) => void;
const handlers = new Map<string, Handler>();

vi.mock('socket.io-client', () => ({
  io: () => ({
    on: (event: string, handler: Handler) => handlers.set(event, handler),
    disconnect: vi.fn(),
  }),
}));

function emit(event: string, payload?: unknown) {
  act(() => handlers.get(event)?.(payload));
}

describe('App', () => {
  beforeEach(() => handlers.clear());

  it('shows the title and every hero', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Crypt Brawl' })).toBeInTheDocument();
    for (const hero of HERO_LIST) {
      expect(screen.getByText(hero.name)).toBeInTheDocument();
    }
  });

  it('reports the server as online after a compatible hello', () => {
    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('Connecting');
    emit(ServerEvents.hello, { protocolVersion: PROTOCOL_VERSION });
    expect(screen.getByRole('status')).toHaveTextContent('Server online');
  });

  it('flags a protocol mismatch', () => {
    render(<App />);
    emit(ServerEvents.hello, { protocolVersion: PROTOCOL_VERSION + 1 });
    expect(screen.getByRole('status')).toHaveTextContent('version mismatch');
  });

  it('reports the server as offline when it cannot connect', () => {
    render(<App />);
    emit('connect_error');
    expect(screen.getByRole('status')).toHaveTextContent('Server offline');
  });
});
