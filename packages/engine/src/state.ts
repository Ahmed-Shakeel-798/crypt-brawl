import type { CardId } from './cards.js';
import type { RngState } from './rng.js';
import type { HeroId } from './types.js';

export type PlayerId = string;

/** One physical card in a match. `uid` is unique within the match. */
export interface CardInstance {
  uid: string;
  cardId: CardId;
}

export interface Guard {
  card: CardInstance;
  durability: number;
  maxDurability: number;
}

export interface PlayerState {
  id: PlayerId;
  heroId: HeroId;
  hp: number;
  hand: CardInstance[];
  /** Index 0 is the top of the pile. */
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  /** Oldest first (R-7.1). */
  guards: Guard[];
  knockedOut: boolean;
}

/** Complete, server-only state of a match. Never send this to clients: use viewFor(). */
export interface GameState {
  status: 'playing' | 'finished';
  /** Seat order (R-3.4). */
  players: PlayerState[];
  activePlayerId: PlayerId;
  playsRemaining: number;
  turnNumber: number;
  winnerId: PlayerId | null;
  rng: RngState;
  nextUid: number;
}
