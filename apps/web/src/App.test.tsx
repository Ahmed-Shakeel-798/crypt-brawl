import { viewFor, type GameEvent, type GameView } from '@crypt-brawl/engine';
import { buildState, uidOf } from '@crypt-brawl/engine/testing';
import { CATALOG } from '@crypt-brawl/game-data';
import { PROTOCOL_VERSION, ServerEvents, type RoomView } from '@crypt-brawl/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Sfx from './lib/sfx.js';

// ---- A fake Socket.IO connection standing in for the server ----
type Handler = (payload?: unknown) => void;
const fake = vi.hoisted(() => ({
  handlers: new Map<string, Handler[]>(),
  sent: [] as Array<{ event: string; payload: unknown }>,
  reply: (() => ({ ok: true })) as (event: string, payload: unknown) => unknown,
}));
vi.mock('socket.io-client', () => ({
  io: () => ({
    on: (event: string, handler: Handler) => {
      fake.handlers.set(event, [...(fake.handlers.get(event) ?? []), handler]);
    },
    timeout: () => ({
      emitWithAck: async (event: string, payload: unknown) => {
        fake.sent.push({ event, payload });
        return fake.reply(event, payload);
      },
    }),
  }),
}));

// Record sounds instead of playing them (the mute switch itself stays real).
const played = vi.hoisted(() => [] as string[]);
vi.mock('./lib/sfx.js', async (importOriginal) => ({
  ...(await importOriginal<typeof Sfx>()),
  playSound: (sound: string) => played.push(sound),
}));

const { App } = await import('./App.js');
const { useStore, initialState } = await import('./store.js');

async function serverSends(event: string, payload?: unknown) {
  await act(async () => {
    for (const handler of fake.handlers.get(event) ?? []) await handler(payload);
  });
}
const lastSent = () => fake.sent.at(-1);

const ANA = { playerId: 'ana', displayName: 'Ana' };
const lobby = (overrides: Partial<RoomView> = {}): RoomView => ({
  code: 'ABCDE',
  hostId: 'ana',
  status: 'lobby',
  seats: [
    { id: 'ana', displayName: 'Ana', heroId: null, ready: false, connected: true, left: false },
    { id: 'ben', displayName: 'Ben', heroId: 'sella', ready: true, connected: true, left: false },
  ],
  ...overrides,
});

/** A real engine position: Ana (Mortis) to play, Ben (Sella) with a guard. */
function position(status: 'playing' | 'finished' = 'playing'): GameView {
  const state = buildState(
    {
      players: [
        {
          id: 'ana',
          heroId: 'mortis',
          hand: ['mortis.bone-spike', 'mortis.dark-mending', 'mortis.raise-the-fallen'],
          discardPile: ['mortis.deaths-grip'],
        },
        {
          id: 'ben',
          heroId: 'sella',
          hp: 7,
          hand: ['sella.spark'],
          guards: [['sella.ash-ward', 2]],
        },
      ],
    },
    CATALOG,
  );
  if (status === 'finished') {
    state.status = 'finished';
    state.winnerId = 'ana';
  }
  return viewFor(state, 'ana');
}

beforeEach(async () => {
  fake.sent.length = 0;
  played.length = 0;
  fake.reply = () => ({ ok: true });
  localStorage.clear();
  useStore.setState({ ...initialState, restoring: false, connection: 'connected' });
});

describe('getting into a room', () => {
  it('asks for a name, creates a session and remembers the token', async () => {
    fake.reply = (event) =>
      event === 'session:create' ? { ok: true, session: ANA, token: 'secret-token' } : { ok: true };
    render(<App />);
    fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: '  Ana ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enter' }));
    await screen.findByText('Welcome, Ana.');
    expect(lastSent()).toEqual({ event: 'session:create', payload: { displayName: 'Ana' } });
    expect(localStorage.getItem('crypt-brawl.token')).toBe('secret-token');
  });

  it('rejects an empty name without calling the server', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Enter' }));
    expect(await screen.findByText('Enter a name')).toBeInTheDocument();
    expect(fake.sent).toHaveLength(0);
  });

  it('resumes a stored session on connect and shows server errors', async () => {
    localStorage.setItem('crypt-brawl.token', 'tok');
    useStore.setState({ restoring: true });
    fake.reply = (event) =>
      event === 'session:resume'
        ? { ok: true, session: ANA, roomCode: null }
        : { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'No room with that code' } };
    render(<App />);
    await serverSends('connect');
    expect(fake.sent[0]).toEqual({ event: 'session:resume', payload: { token: 'tok' } });
    fireEvent.change(await screen.findByLabelText(/join a friend/i), {
      target: { value: 'zzzzz' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join room' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No room with that code');
    expect(lastSent()).toEqual({ event: 'room:join', payload: { roomCode: 'ZZZZZ' } });
  });

  it('forgets a session the server no longer knows', async () => {
    localStorage.setItem('crypt-brawl.token', 'old');
    fake.reply = () => ({ ok: false, error: { code: 'SESSION_NOT_FOUND', message: 'expired' } });
    render(<App />);
    await serverSends('connect');
    expect(await screen.findByLabelText(/your name/i)).toBeInTheDocument();
    expect(localStorage.getItem('crypt-brawl.token')).toBeNull();
  });

  it('warns when the server runs a different protocol version', async () => {
    render(<App />);
    await serverSends(ServerEvents.hello, { protocolVersion: PROTOCOL_VERSION + 1 });
    expect(screen.getByRole('status')).toHaveTextContent('new version');
  });
});

describe('lobby', () => {
  beforeEach(() => useStore.setState({ session: ANA }));

  it('shows the code and seats, picks a hero and readies up', async () => {
    render(<App />);
    await serverSends(ServerEvents.roomState, lobby());
    expect(screen.getByTestId('room-code')).toHaveTextContent('ABCDE');
    expect(window.location.search).toBe('?room=ABCDE');
    // Sella is taken by Ben.
    expect(screen.getByRole('button', { name: /Sella Cinderveil/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Pick a hero first' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Ryn Quickwind/ }));
    await waitFor(() =>
      expect(lastSent()).toEqual({ event: 'lobby:pick-hero', payload: { heroId: 'ryn' } }),
    );
    await serverSends(
      ServerEvents.roomState,
      lobby({ seats: [{ ...lobby().seats[0]!, heroId: 'ryn' }, lobby().seats[1]!] }),
    );
    fireEvent.click(screen.getByRole('button', { name: "I'm ready" }));
    await waitFor(() =>
      expect(lastSent()).toEqual({ event: 'lobby:ready', payload: { ready: true } }),
    );
    expect(screen.getByRole('button', { name: 'Start the brawl' })).toBeDisabled();
  });

  it('lets the host start once everyone is ready', async () => {
    render(<App />);
    const ready = lobby({
      seats: lobby().seats.map((s) => ({ ...s, heroId: s.heroId ?? 'ryn', ready: true })),
    });
    await serverSends(ServerEvents.roomState, ready);
    fireEvent.click(screen.getByRole('button', { name: 'Start the brawl' }));
    await waitFor(() => expect(lastSent()).toEqual({ event: 'game:start', payload: {} }));
  });
});

describe('game table', () => {
  beforeEach(async () => {
    useStore.setState({ session: ANA });
    render(<App />);
    await serverSends(ServerEvents.roomState, lobby({ status: 'playing' }));
    await serverSends(ServerEvents.gameState, position());
  });

  it('shows whose turn it is, both heroes and your hand', () => {
    expect(screen.getByText(/Your turn — 1 play left/)).toBeInTheDocument();
    const hand = screen.getByRole('list', { name: 'Your hand' });
    expect(within(hand).getAllByRole('button')).toHaveLength(3);
    expect(within(screen.getByTestId('player-ben')).getByText('7 HP')).toBeInTheDocument();
  });

  it('plays a strike after choosing a target', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Select Bone Spike' }));
    const play = screen.getByRole('button', { name: 'Play Bone Spike' });
    expect(play).toBeDisabled();
    // The play bar spells out what the card does.
    expect(screen.getByTestId('draft-bar')).toHaveTextContent('Deal 2 damage to one opponent.');
    fireEvent.click(screen.getByRole('button', { name: 'Target Ben' }));
    expect(play).toBeEnabled();
    fireEvent.click(play);
    const state = buildState(
      { players: [{ id: 'ana', heroId: 'mortis', hand: ['mortis.bone-spike'] }] },
      CATALOG,
    );
    const uid = uidOf(state, 'ana', 'mortis.bone-spike');
    await waitFor(() =>
      expect(lastSent()).toEqual({
        event: 'game:play',
        payload: { cardUid: uid, choices: { target: 'ben' } },
      }),
    );
  });

  it('can pick a card to take back with Raise the Fallen', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Select Raise the Fallen' }));
    fireEvent.click(screen.getByRole('button', { name: "Take back Death's Grip" }));
    fireEvent.click(screen.getByRole('button', { name: 'Play Raise the Fallen' }));
    await waitFor(() => expect(lastSent()?.event).toBe('game:play'));
    expect(lastSent()?.payload).toMatchObject({ choices: { recoverUid: expect.any(String) } });
  });

  it('cancels a half-made play', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Select Bone Spike' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('draft-bar')).not.toBeInTheDocument();
  });

  it('turns events into log lines and floating numbers', async () => {
    const events: GameEvent[] = [
      { type: 'CARD_PLAYED', playerId: 'ana', card: { uid: 'x', cardId: 'mortis.bone-spike' } },
      { type: 'DAMAGE_DEALT', sourceId: 'ana', targetId: 'ben', amount: 2, hp: 5 },
    ];
    await serverSends(ServerEvents.gameEvents, { events });
    expect(screen.getAllByText('Ben took 2 damage (5 HP left).').length).toBeGreaterThan(0);
    expect(within(screen.getByTestId('player-ben')).getByText('−2')).toBeInTheDocument();
  });

  it('plays sounds for events, and the speaker button turns them off', async () => {
    const events: GameEvent[] = [
      { type: 'CARD_PLAYED', playerId: 'ben', card: { uid: 'x', cardId: 'sella.firebolt' } },
      { type: 'DAMAGE_DEALT', sourceId: 'ben', targetId: 'ana', amount: 2, hp: 5 },
      { type: 'TURN_STARTED', playerId: 'ana', turnNumber: 4 },
    ];
    await serverSends(ServerEvents.gameEvents, { events });
    expect(played).toEqual(['play', 'hurt', 'yourTurn']);

    const speaker = screen.getByRole('button', { name: 'Turn sound off' });
    fireEvent.click(speaker);
    expect(speaker).toHaveAttribute('aria-pressed', 'true');
    expect(speaker).toHaveAccessibleName('Turn sound on');
    expect(localStorage.getItem('crypt-brawl.muted')).toBe('1');
  });

  it('shows the result and lets the host go back to the lobby', async () => {
    await serverSends(ServerEvents.roomState, lobby({ status: 'finished' }));
    await serverSends(ServerEvents.gameState, position('finished'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('You win!')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Back to lobby/ }));
    await waitFor(() => expect(lastSent()).toEqual({ event: 'room:back-to-lobby', payload: {} }));
  });
});

describe('cards with optional choices', () => {
  beforeEach(async () => {
    useStore.setState({ session: ANA });
    const state = buildState(
      {
        players: [
          {
            id: 'ana',
            heroId: 'sella',
            hand: ['sella.kindling', 'sella.melt-armor', 'sella.spark', 'sella.scorch'],
          },
          {
            id: 'ben',
            heroId: 'brakka',
            hand: ['brakka.reforge'],
            guards: [['brakka.iron-wall', 3]],
          },
        ],
      },
      CATALOG,
    );
    render(<App />);
    await serverSends(ServerEvents.roomState, lobby({ status: 'playing' }));
    await serverSends(ServerEvents.gameState, viewFor(state, 'ana'));
  });

  it('Melt Armor: tap a guard to destroy it', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Select Melt Armor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Destroy Iron Wall' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play Melt Armor' }));
    await waitFor(() => expect(lastSent()?.event).toBe('game:play'));
    expect(lastSent()?.payload).toMatchObject({ choices: { guardUid: expect.any(String) } });
  });

  it('Kindling: tap other hand cards to mark them for discard', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Select Kindling' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard Spark' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard Scorch' }));
    expect(screen.getByText(/2 chosen/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play Kindling' }));
    await waitFor(() => expect(lastSent()?.event).toBe('game:play'));
    const payload = lastSent()?.payload as { choices: { discardUids: string[] } };
    expect(payload.choices.discardUids).toHaveLength(2);
  });
});

describe('card gallery', () => {
  it('opens with ?cards, whatever the session state', () => {
    window.history.replaceState(null, '', '/?cards');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'All cards' })).toBeInTheDocument();
    window.history.replaceState(null, '', '/');
  });
});

describe('sound preview', () => {
  it('opens with ?sounds and lists every sound', () => {
    window.history.replaceState(null, '', '/?sounds');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Sound effects' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /yourTurn/ }));
    expect(played).toEqual(['yourTurn']);
    window.history.replaceState(null, '', '/');
  });
});
