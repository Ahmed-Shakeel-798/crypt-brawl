import type { GameEvent, GameView, HeroId } from '@crypt-brawl/engine';
import {
  ClientEvents,
  HelloPayloadSchema,
  PROTOCOL_VERSION,
  ServerEvents,
  type Result,
  type RoomView,
  type SessionInfo,
} from '@crypt-brawl/shared';
import { describeEvent } from '@crypt-brawl/game-data';
import { create } from 'zustand';
import {
  chooseOpponent,
  missingChoice,
  startDraft,
  toChoices,
  toggleDiscard,
  toggleGuard,
  toggleRecover,
  type PlayDraft,
} from './lib/draft.js';
import { isMuted, playSound, setMuted } from './lib/sfx.js';
import { cuesFor } from './lib/sound-cues.js';
import { call, getSocket } from './lib/socket.js';
import { roomFromUrl, setRoomInUrl, storage } from './lib/storage.js';

export type Connection = 'connecting' | 'connected' | 'offline' | 'incompatible';

export interface LogEntry {
  id: number;
  text: string;
  important: boolean;
}

/** A short-lived visual effect on a player (floating number, shake). */
export interface Effect {
  id: number;
  playerId: string;
  text: string;
  kind: 'damage' | 'heal' | 'guard' | 'out';
}

export interface LastPlay {
  id: number;
  playerId: string;
  cardId: string;
}

export interface State {
  connection: Connection;
  /** True until the first resume attempt has finished. */
  restoring: boolean;
  session: SessionInfo | null;
  room: RoomView | null;
  game: GameView | null;
  log: LogEntry[];
  effects: Effect[];
  lastPlay: LastPlay | null;
  draft: PlayDraft | null;
  error: string | null;
  busy: boolean;
  /** Room code from an invite link, joined automatically once there is a session. */
  inviteCode: string | null;
  /** Card shown full size in the zoom overlay. */
  zoomCardId: string | null;
  /** Sound effects off (remembered on this device). */
  muted: boolean;
}

export interface Actions {
  createSession(displayName: string): Promise<boolean>;
  createRoom(): Promise<void>;
  joinRoom(code: string): Promise<boolean>;
  leaveRoom(): Promise<void>;
  pickHero(heroId: HeroId | null): Promise<void>;
  setReady(ready: boolean): Promise<void>;
  startGame(): Promise<void>;
  backToLobby(): Promise<void>;
  selectCard(cardUid: string, cardId: string): void;
  cancelDraft(): void;
  tapOpponent(playerId: string): void;
  tapGuard(guardUid: string): void;
  tapHandCard(cardUid: string): void;
  tapDiscard(cardUid: string): void;
  playDraft(): Promise<void>;
  dismissError(): void;
  zoomCard(cardId: string): void;
  closeZoom(): void;
  toggleMute(): void;
}

const LOG_LIMIT = 60;
const EFFECT_MS = 1_600;
let nextId = 1;
let errorTimer: ReturnType<typeof setTimeout> | undefined;

export const initialState: State = {
  connection: 'connecting',
  restoring: true,
  session: null,
  room: null,
  game: null,
  log: [],
  effects: [],
  lastPlay: null,
  draft: null,
  error: null,
  busy: false,
  inviteCode: null,
  zoomCardId: null,
  muted: false,
};

export const useStore = create<State & Actions>()((set, get) => {
  const showError = (message: string) => {
    set({ error: message });
    clearTimeout(errorTimer);
    errorTimer = setTimeout(() => set({ error: null }), 5_000);
  };

  /** Runs a command, toggling `busy` and surfacing errors. Returns the result. */
  const run = async <T>(promise: Promise<Result<T>>): Promise<Result<T>> => {
    set({ busy: true });
    const result = await promise;
    set({ busy: false });
    if (!result.ok) showError(result.error.message);
    return result;
  };

  const nameOf = (playerId: string) =>
    get().room?.seats.find((s) => s.id === playerId)?.displayName ?? 'Someone';

  const addEffect = (effect: Omit<Effect, 'id'>) => {
    const id = nextId++;
    set((s) => ({ effects: [...s.effects, { ...effect, id }] }));
    setTimeout(() => set((s) => ({ effects: s.effects.filter((e) => e.id !== id) })), EFFECT_MS);
  };

  const onEvents = (events: GameEvent[]) => {
    const entries: LogEntry[] = [];
    for (const event of events) {
      const text = describeEvent(event, nameOf);
      if (text) {
        const important = event.type === 'PLAYER_KNOCKED_OUT' || event.type === 'GAME_FINISHED';
        entries.push({ id: nextId++, text, important });
      }
      if (event.type === 'GAME_STARTED') set({ log: [], lastPlay: null });
      if (event.type === 'CARD_PLAYED') {
        set({ lastPlay: { id: nextId++, playerId: event.playerId, cardId: event.card.cardId } });
      }
      if (event.type === 'DAMAGE_DEALT') {
        addEffect({ playerId: event.targetId, text: `−${event.amount}`, kind: 'damage' });
      }
      if (event.type === 'HEALED') {
        addEffect({ playerId: event.playerId, text: `+${event.amount}`, kind: 'heal' });
      }
      if (event.type === 'GUARD_DAMAGED') {
        addEffect({ playerId: event.ownerId, text: `🛡−${event.amount}`, kind: 'guard' });
      }
      if (event.type === 'PLAYER_KNOCKED_OUT') {
        addEffect({ playerId: event.playerId, text: 'OUT', kind: 'out' });
      }
    }
    if (entries.length > 0) set((s) => ({ log: [...s.log, ...entries].slice(-LOG_LIMIT) }));
    for (const cue of cuesFor(events, get().session?.playerId ?? null)) {
      playSound(cue.sound, cue.delayMs);
    }
  };

  const afterSession = async () => {
    const { room, inviteCode } = get();
    if (!room && inviteCode) {
      set({ inviteCode: null });
      await get().joinRoom(inviteCode);
    }
  };

  // ---- Socket wiring (runs once, when the store is created) ----
  const socket = getSocket();

  socket.on('connect', async () => {
    set({ connection: 'connected' });
    const token = storage.getToken();
    if (!token) {
      set({ restoring: false });
      return;
    }
    const result = await call(ClientEvents.resumeSession, { token });
    if (result.ok) {
      set({ session: result.session, restoring: false });
      await afterSession();
    } else {
      // The server forgot us (e.g. it restarted): start again from the name screen.
      storage.setToken(null);
      set({ session: null, room: null, game: null, restoring: false });
    }
  });
  socket.on('disconnect', () => set({ connection: 'offline' }));
  socket.on('connect_error', () => set({ connection: 'offline', restoring: false }));

  socket.on(ServerEvents.hello, (payload) => {
    const hello = HelloPayloadSchema.safeParse(payload);
    if (hello.success && hello.data.protocolVersion !== PROTOCOL_VERSION) {
      set({ connection: 'incompatible' });
    }
  });
  socket.on(ServerEvents.roomState, (room) => {
    const leftGame = !room || room.status === 'lobby';
    set((s) => ({
      room,
      game: leftGame ? null : s.game,
      draft: leftGame ? null : s.draft,
    }));
    setRoomInUrl(room?.code ?? null);
  });
  socket.on(ServerEvents.gameState, (game) => {
    set((s) => {
      // Drop a half-made play if it is no longer our turn or the card has gone.
      const draft = s.draft;
      const stillValid =
        draft &&
        game.status === 'playing' &&
        game.activePlayerId === game.you?.id &&
        game.you.hand.some((c) => c.uid === draft.cardUid);
      return { game, draft: stillValid ? draft : null };
    });
  });
  socket.on(ServerEvents.gameEvents, ({ events }) => onEvents(events));

  return {
    ...initialState,
    inviteCode: roomFromUrl(),
    muted: isMuted(),

    async createSession(displayName) {
      storage.setName(displayName);
      const result = await run(call(ClientEvents.createSession, { displayName }));
      if (!result.ok) return false;
      storage.setToken(result.token);
      set({ session: result.session });
      await afterSession();
      return true;
    },

    async createRoom() {
      await run(call(ClientEvents.createRoom, {}));
    },

    async joinRoom(code) {
      return (await run(call(ClientEvents.joinRoom, { roomCode: code }))).ok;
    },

    async leaveRoom() {
      const result = await run(call(ClientEvents.leaveRoom, {}));
      if (result.ok) set({ room: null, game: null, draft: null, log: [] });
    },

    async pickHero(heroId) {
      await run(call(ClientEvents.pickHero, { heroId }));
    },

    async setReady(ready) {
      await run(call(ClientEvents.setReady, { ready }));
    },

    async startGame() {
      await run(call(ClientEvents.startGame, {}));
    },

    async backToLobby() {
      await run(call(ClientEvents.backToLobby, {}));
    },

    selectCard(cardUid, cardId) {
      const { game, draft } = get();
      if (!game || game.activePlayerId !== game.you?.id || game.status !== 'playing') return;
      set({ draft: draft?.cardUid === cardUid ? null : startDraft(cardUid, cardId) });
    },

    cancelDraft: () => set({ draft: null }),

    tapOpponent(playerId) {
      const { draft } = get();
      if (draft) set({ draft: chooseOpponent(draft, playerId) });
    },

    tapGuard(guardUid) {
      const { draft } = get();
      if (draft) set({ draft: toggleGuard(draft, guardUid) });
    },

    tapHandCard(cardUid) {
      const { draft } = get();
      if (draft) set({ draft: toggleDiscard(draft, cardUid) });
    },

    tapDiscard(cardUid) {
      const { draft } = get();
      if (draft) set({ draft: toggleRecover(draft, cardUid) });
    },

    async playDraft() {
      const { draft } = get();
      if (!draft || missingChoice(draft)) return;
      const result = await run(
        call(ClientEvents.playCard, { cardUid: draft.cardUid, choices: toChoices(draft) }),
      );
      if (result.ok) set({ draft: null });
    },

    dismissError: () => set({ error: null }),
    zoomCard: (cardId) => set({ zoomCardId: cardId }),
    closeZoom: () => set({ zoomCardId: null }),
    toggleMute() {
      const muted = !get().muted;
      setMuted(muted);
      set({ muted });
    },
  };
});
