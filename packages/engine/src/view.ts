import { clone } from './clone.js';
import type { CardInstance, GameState, Guard, PlayerId } from './state.js';
import type { HeroId } from './types.js';

export interface PlayerView {
  id: PlayerId;
  heroId: HeroId;
  hp: number;
  knockedOut: boolean;
  handCount: number;
  drawPileCount: number;
  discardPile: CardInstance[];
  guards: Guard[];
}

/** What one player is allowed to see (R-11). Safe to send to that player. */
export interface GameView {
  status: GameState['status'];
  activePlayerId: PlayerId;
  playsRemaining: number;
  turnNumber: number;
  winnerId: PlayerId | null;
  players: PlayerView[];
  /** The viewer's own hand; null for spectators. */
  you: { id: PlayerId; hand: CardInstance[] } | null;
}

/** Projects the full state down to what `viewerId` may see. Never includes the RNG or draw piles. */
export function viewFor(state: GameState, viewerId: PlayerId | null): GameView {
  const viewer = viewerId === null ? undefined : state.players.find((p) => p.id === viewerId);
  return clone({
    status: state.status,
    activePlayerId: state.activePlayerId,
    playsRemaining: state.playsRemaining,
    turnNumber: state.turnNumber,
    winnerId: state.winnerId,
    players: state.players.map((p) => ({
      id: p.id,
      heroId: p.heroId,
      hp: p.hp,
      knockedOut: p.knockedOut,
      handCount: p.hand.length,
      drawPileCount: p.drawPile.length,
      discardPile: p.discardPile,
      guards: p.guards,
    })),
    you: viewer ? { id: viewer.id, hand: viewer.hand } : null,
  });
}
