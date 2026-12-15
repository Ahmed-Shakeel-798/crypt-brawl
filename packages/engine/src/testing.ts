/**
 * Helpers for building exact game positions in tests. Not used by the server.
 */
import type { PlayChoices } from './actions.js';
import { guardDurability, type CardId, type Catalog } from './cards.js';
import { applyAction } from './engine.js';
import type { GameEvent } from './events.js';
import { seedRng } from './rng.js';
import { RULES } from './rules.js';
import type { CardInstance, GameState, PlayerId, PlayerState } from './state.js';
import type { HeroId } from './types.js';

export interface PlayerSpec {
  id: PlayerId;
  heroId: HeroId;
  hp?: number;
  hand?: CardId[];
  /** Index 0 is the top of the pile. */
  drawPile?: CardId[];
  discardPile?: CardId[];
  /** Oldest first: `[cardId, current durability]`. */
  guards?: Array<[CardId, number]>;
  knockedOut?: boolean;
}

export interface StateSpec {
  players: PlayerSpec[];
  /** Defaults to the first player. */
  active?: PlayerId;
  /** Defaults to 1. */
  plays?: number;
  seed?: string;
  turnNumber?: number;
}

/** Builds a GameState directly, bypassing setup. Card uids are `<playerId>:<n>`. */
export function buildState(spec: StateSpec, catalog: Catalog): GameState {
  let n = 0;
  const players: PlayerState[] = spec.players.map((p) => {
    const make = (cardId: CardId): CardInstance => {
      if (!catalog.cards[cardId]) throw new Error(`Unknown card id "${cardId}"`);
      return { uid: `${p.id}:${++n}`, cardId };
    };
    return {
      id: p.id,
      heroId: p.heroId,
      hp: p.knockedOut ? 0 : (p.hp ?? RULES.startingHp),
      hand: (p.hand ?? []).map(make),
      drawPile: (p.drawPile ?? []).map(make),
      discardPile: (p.discardPile ?? []).map(make),
      guards: (p.guards ?? []).map(([cardId, durability]) => {
        const card = make(cardId);
        const max = guardDurability(catalog.cards[cardId]!) ?? durability;
        return { card, durability, maxDurability: max };
      }),
      knockedOut: p.knockedOut ?? false,
    };
  });
  return {
    status: 'playing',
    players,
    activePlayerId: spec.active ?? players[0]!.id,
    playsRemaining: spec.plays ?? 1,
    turnNumber: spec.turnNumber ?? 1,
    winnerId: null,
    rng: seedRng(spec.seed ?? 'test'),
    nextUid: n + 1,
  };
}

export type Zone = 'hand' | 'drawPile' | 'discardPile' | 'guards';

/** Finds the uid of the first card with `cardId` in a player's zone. */
export function uidOf(state: GameState, playerId: PlayerId, cardId: CardId, zone: Zone = 'hand') {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new Error(`Unknown player "${playerId}"`);
  const cards = zone === 'guards' ? player.guards.map((g) => g.card) : player[zone];
  const card = cards.find((c) => c.cardId === cardId);
  if (!card) throw new Error(`${playerId} has no ${cardId} in ${zone}`);
  return card.uid;
}

export function player(state: GameState, playerId: PlayerId): PlayerState {
  const found = state.players.find((p) => p.id === playerId);
  if (!found) throw new Error(`Unknown player "${playerId}"`);
  return found;
}

/** Plays `cardId` from the active player's hand and throws if the engine rejects it. */
export function play(
  state: GameState,
  catalog: Catalog,
  playerId: PlayerId,
  cardId: CardId,
  choices?: PlayChoices,
): { state: GameState; events: GameEvent[] } {
  const result = applyAction(
    state,
    {
      type: 'PLAY_CARD',
      playerId,
      cardUid: uidOf(state, playerId, cardId),
      ...(choices ? { choices } : {}),
    },
    catalog,
  );
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return { state: result.state, events: result.events };
}

/** Durabilities of a player's guards, oldest first, as `[cardId, durability]`. */
export function guardsOf(state: GameState, playerId: PlayerId): Array<[CardId, number]> {
  return player(state, playerId).guards.map((g) => [g.card.cardId, g.durability]);
}

/** Card ids in a zone, in order. */
export function cardsIn(state: GameState, playerId: PlayerId, zone: Exclude<Zone, 'guards'>) {
  return player(state, playerId)[zone].map((c) => c.cardId);
}
