import { clone } from './clone.js';
import type { GameAction, PlayChoices } from './actions.js';
import { guardDurability, type Catalog } from './cards.js';
import {
  cardDef,
  drawCards,
  endTurn,
  findPlayer,
  finishAction,
  knockOut,
  refillEmptyHands,
  startTurn,
  type Ctx,
} from './context.js';
import { resolveEffect } from './effects.js';
import { gameError, type GameError } from './errors.js';
import type { GameEvent } from './events.js';
import { randomInt, seedRng, shuffle } from './rng.js';
import { RULES } from './rules.js';
import type { CardInstance, GameState, PlayerId, PlayerState } from './state.js';
import type { HeroId } from './types.js';
import { validateChoices } from './validate.js';

export interface GameSetup {
  /** Seat order (R-3.4). */
  players: ReadonlyArray<{ id: PlayerId; heroId: HeroId }>;
  /** Secret seed; the server generates it from a secure random source. */
  seed: string;
}

export interface GameStart {
  state: GameState;
  events: GameEvent[];
}

export type ActionResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: GameError };

/** R-3: set up a match. Throws on an invalid setup (the lobby validates this first). */
export function createGame(setup: GameSetup, catalog: Catalog): GameStart {
  const { players, seed } = setup;
  if (players.length < RULES.minPlayers || players.length > RULES.maxPlayers) {
    throw new Error(`A match needs ${RULES.minPlayers}–${RULES.maxPlayers} players`);
  }
  if (new Set(players.map((p) => p.id)).size !== players.length) {
    throw new Error('Player ids must be unique');
  }
  if (new Set(players.map((p) => p.heroId)).size !== players.length) {
    throw new Error('Each player must pick a different hero (R-3.1)');
  }

  const state: GameState = {
    status: 'playing',
    players: [],
    activePlayerId: '',
    playsRemaining: 0,
    turnNumber: 0,
    winnerId: null,
    rng: seedRng(seed),
    nextUid: 1,
  };

  for (const { id, heroId } of players) {
    const deck = catalog.decks[heroId];
    if (!deck || deck.length !== RULES.deckSize) {
      throw new Error(`Hero "${heroId}" must have a ${RULES.deckSize}-card deck`);
    }
    const drawPile: CardInstance[] = deck.map((cardId) => ({
      uid: `c${state.nextUid++}`,
      cardId,
    }));
    shuffle(state.rng, drawPile);
    state.players.push({
      id,
      heroId,
      hp: RULES.startingHp,
      hand: [],
      drawPile,
      discardPile: [],
      guards: [],
      knockedOut: false,
    });
  }

  const ctx: Ctx = { state, catalog, events: [] };
  const firstPlayer = state.players[randomInt(state.rng, state.players.length)] as PlayerState;
  ctx.events.push({
    type: 'GAME_STARTED',
    seats: state.players.map((p) => p.id),
    firstPlayerId: firstPlayer.id,
  });
  for (const player of state.players) drawCards(ctx, player, RULES.openingHandSize, 'setup');
  startTurn(ctx, firstPlayer.id);

  return { state, events: ctx.events };
}

/** Applies one action. Pure: the input state is never modified. */
export function applyAction(state: GameState, action: GameAction, catalog: Catalog): ActionResult {
  if (state.status !== 'playing') {
    return { ok: false, error: gameError('GAME_OVER', 'The match is over') };
  }
  const ctx: Ctx = { state: clone(state), catalog, events: [] };

  const error = action.type === 'PLAY_CARD' ? playCard(ctx, action) : forfeit(ctx, action);
  if (error) return { ok: false, error };
  finishAction(ctx);
  return { ok: true, state: ctx.state, events: ctx.events };
}

function playCard(ctx: Ctx, action: Extract<GameAction, { type: 'PLAY_CARD' }>): GameError | null {
  const { state } = ctx;
  const player = findPlayer(state, action.playerId);
  if (!player) return gameError('UNKNOWN_PLAYER', 'You are not in this match');
  if (player.knockedOut) return gameError('PLAYER_KNOCKED_OUT', 'You have been knocked out');
  if (state.activePlayerId !== player.id) return gameError('NOT_YOUR_TURN', 'It is not your turn');

  const handIndex = player.hand.findIndex((c) => c.uid === action.cardUid);
  const card = player.hand[handIndex];
  if (!card) return gameError('CARD_NOT_IN_HAND', 'That card is not in your hand');
  const def = cardDef(ctx, card);
  const choices: PlayChoices = action.choices ?? {};

  const invalid = validateChoices(state, player, def, card.uid, choices);
  if (invalid) return invalid;

  // R-5.2: play the card, then resolve its symbols in order.
  player.hand.splice(handIndex, 1);
  state.playsRemaining -= 1;
  ctx.events.push({ type: 'CARD_PLAYED', playerId: player.id, card });

  for (const effect of def.effects) {
    if (state.status !== 'playing') break; // R-9.2: the match ended mid-card
    resolveEffect(ctx, player, effect, choices);
  }

  // R-8.1 / R-6.5: the card becomes a guard or goes to the discard pile.
  const durability = guardDurability(def);
  if (durability !== null) {
    player.guards.push({ card, durability, maxDurability: durability });
    ctx.events.push({ type: 'GUARD_RAISED', playerId: player.id, card, durability });
  } else {
    player.discardPile.push(card);
  }

  if (state.status !== 'playing') return null;

  refillEmptyHands(ctx); // R-6.1
  // R-5.4, R-5.7: the turn ends when plays run out or there is nothing left to play.
  if (state.playsRemaining <= 0 || player.hand.length === 0) endTurn(ctx);
  return null;
}

function forfeit(ctx: Ctx, action: Extract<GameAction, { type: 'FORFEIT' }>): GameError | null {
  const { state } = ctx;
  const player = findPlayer(state, action.playerId);
  if (!player) return gameError('UNKNOWN_PLAYER', 'You are not in this match');
  if (player.knockedOut)
    return gameError('PLAYER_KNOCKED_OUT', 'You have already been knocked out');

  const wasActive = state.activePlayerId === player.id;
  knockOut(ctx, player, action.reason); // R-9.3
  if (state.status === 'playing' && wasActive) endTurn(ctx);
  return null;
}
