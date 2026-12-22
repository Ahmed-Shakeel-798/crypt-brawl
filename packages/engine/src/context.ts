import type { Catalog, CardDefinition } from './cards.js';
import type { GameEvent } from './events.js';
import { shuffle } from './rng.js';
import { RULES } from './rules.js';
import type { CardInstance, GameState, PlayerId, PlayerState } from './state.js';

/**
 * Mutable working context for one action. The engine clones the incoming state first,
 * so these helpers mutate the clone and the public API stays pure.
 */
export interface Ctx {
  state: GameState;
  catalog: Catalog;
  events: GameEvent[];
}

export function cardDef(ctx: Ctx, card: CardInstance): CardDefinition {
  const def = ctx.catalog.cards[card.cardId];
  if (!def) throw new Error(`Unknown card id "${card.cardId}"`);
  return def;
}

export function findPlayer(state: GameState, id: PlayerId): PlayerState | undefined {
  return state.players.find((p) => p.id === id);
}

export function getPlayer(state: GameState, id: PlayerId): PlayerState {
  const player = findPlayer(state, id);
  if (!player) throw new Error(`Unknown player "${id}"`);
  return player;
}

export function alivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.knockedOut);
}

/** Alive players in seat order, starting with `fromId` (included if alive). */
export function seatOrderFrom(state: GameState, fromId: PlayerId): PlayerState[] {
  const start = state.players.findIndex((p) => p.id === fromId);
  const ordered = [...state.players.slice(start), ...state.players.slice(0, start)];
  return ordered.filter((p) => !p.knockedOut);
}

/** Alive opponents of `playerId`, in seat order starting after them. */
export function opponentsOf(state: GameState, playerId: PlayerId): PlayerState[] {
  return seatOrderFrom(state, playerId).filter((p) => p.id !== playerId);
}

/** R-6.1 – R-6.3: draw cards, reshuffling the discard pile when the draw pile runs out. */
export function drawCards(
  ctx: Ctx,
  player: PlayerState,
  amount: number,
  reason: 'setup' | 'turn' | 'effect' | 'refill',
): number {
  let drawn = 0;
  for (let i = 0; i < amount; i++) {
    if (player.drawPile.length === 0) {
      if (player.discardPile.length === 0) break; // R-6.3
      player.drawPile = player.discardPile;
      player.discardPile = [];
      shuffle(ctx.state.rng, player.drawPile);
      ctx.events.push({
        type: 'DECK_RESHUFFLED',
        playerId: player.id,
        count: player.drawPile.length,
      });
    }
    const card = player.drawPile.shift();
    if (!card) break;
    player.hand.push(card);
    drawn++;
  }
  if (drawn > 0)
    ctx.events.push({ type: 'CARDS_DRAWN', playerId: player.id, count: drawn, reason });
  return drawn;
}

/** R-3.2, E7: heal without exceeding max HP. */
export function heal(ctx: Ctx, player: PlayerState, amount: number): void {
  if (player.knockedOut || amount <= 0) return;
  const healed = Math.min(amount, RULES.maxHp - player.hp);
  if (healed <= 0) return;
  player.hp += healed;
  ctx.events.push({ type: 'HEALED', playerId: player.id, amount: healed, hp: player.hp });
}

/** R-9.1, R-9.4: remove a hero from the match and end it if one hero remains. */
export function knockOut(
  ctx: Ctx,
  player: PlayerState,
  reason: 'damage' | 'left' | 'disconnected',
): void {
  if (player.knockedOut) return;
  player.knockedOut = true;
  player.hp = 0;
  player.hand = [];
  player.drawPile = [];
  player.discardPile = [];
  player.guards = [];
  ctx.events.push({ type: 'PLAYER_KNOCKED_OUT', playerId: player.id, reason });

  // R-9.4: the match ends now; GAME_FINISHED is announced once the whole action has
  // resolved (see finishAction), so it is always the last event.
  const alive = alivePlayers(ctx.state);
  if (alive.length === 1 && ctx.state.status === 'playing') {
    const winner = alive[0] as PlayerState;
    ctx.state.status = 'finished';
    ctx.state.winnerId = winner.id;
    ctx.state.playsRemaining = 0;
  }
}

/** Appends GAME_FINISHED if this action ended the match. */
export function finishAction(ctx: Ctx): void {
  if (ctx.state.status === 'finished' && ctx.state.winnerId !== null) {
    ctx.events.push({ type: 'GAME_FINISHED', winnerId: ctx.state.winnerId });
  }
}

/**
 * R-7.1 – R-7.3: damage goes through the target's guards (oldest first, carrying over),
 * then to HP. Returns the HP damage dealt.
 */
export function dealDamage(
  ctx: Ctx,
  sourceId: PlayerId,
  target: PlayerState,
  amount: number,
): number {
  if (target.knockedOut || ctx.state.status !== 'playing' || amount <= 0) return 0;
  let remaining = amount;

  while (remaining > 0 && target.guards.length > 0) {
    const guard = target.guards[0]!;
    const absorbed = Math.min(remaining, guard.durability);
    guard.durability -= absorbed;
    remaining -= absorbed;
    ctx.events.push({
      type: 'GUARD_DAMAGED',
      ownerId: target.id,
      guardUid: guard.card.uid,
      amount: absorbed,
      durability: guard.durability,
    });
    if (guard.durability <= 0) {
      target.guards.shift();
      target.discardPile.push(guard.card);
      ctx.events.push({ type: 'GUARD_DESTROYED', ownerId: target.id, card: guard.card });
    }
  }

  if (remaining <= 0) return 0;
  const hpDamage = Math.min(remaining, target.hp);
  target.hp -= hpDamage;
  ctx.events.push({
    type: 'DAMAGE_DEALT',
    sourceId,
    targetId: target.id,
    amount: hpDamage,
    hp: target.hp,
  });
  if (target.hp <= 0) knockOut(ctx, target, 'damage');
  return hpDamage;
}

/** R-5.1: begin a turn. R-5.7: skip players who have no card to play. */
export function startTurn(ctx: Ctx, playerId: PlayerId): void {
  const { state } = ctx;
  // Each alive player gets at most one chance; a full loop without a playable hand is a bug.
  for (const player of seatOrderFrom(state, playerId)) {
    state.turnNumber += 1;
    state.activePlayerId = player.id;
    state.playsRemaining = RULES.playsPerTurn;
    ctx.events.push({ type: 'TURN_STARTED', playerId: player.id, turnNumber: state.turnNumber });
    // R-5.1: going first is an edge in 2-player matches, so that player skips the first draw.
    const firstTurnOfDuel = state.turnNumber === 1 && state.players.length === 2;
    drawCards(
      ctx,
      player,
      firstTurnOfDuel ? RULES.firstTurnDrawsTwoPlayer : RULES.drawsPerTurn,
      'turn',
    );
    if (player.hand.length > 0) return;
    ctx.events.push({ type: 'TURN_SKIPPED', playerId: player.id });
  }
  throw new Error('No player has a card to play');
}

/** R-5.4: pass the turn to the next alive player in seat order. */
export function endTurn(ctx: Ctx): void {
  const { state } = ctx;
  if (state.status !== 'playing') return;
  const seat = state.players.findIndex((p) => p.id === state.activePlayerId);
  for (let offset = 1; offset <= state.players.length; offset++) {
    const next = state.players[(seat + offset) % state.players.length]!;
    if (!next.knockedOut) {
      startTurn(ctx, next.id);
      return;
    }
  }
}

/** R-6.1: every alive player with an empty hand draws 2, active player first. */
export function refillEmptyHands(ctx: Ctx): void {
  for (const player of seatOrderFrom(ctx.state, ctx.state.activePlayerId)) {
    if (player.hand.length === 0) drawCards(ctx, player, RULES.emptyHandRefill, 'refill');
  }
}
