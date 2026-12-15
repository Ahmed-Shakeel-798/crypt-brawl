import type { CardInstance, PlayerId } from './state.js';

/**
 * Everything that happened while applying an action, in order. Every event is public
 * information (R-11): drawn cards are reported as counts only.
 */
export type GameEvent =
  | { type: 'GAME_STARTED'; seats: PlayerId[]; firstPlayerId: PlayerId }
  | { type: 'TURN_STARTED'; playerId: PlayerId; turnNumber: number }
  | {
      type: 'CARDS_DRAWN';
      playerId: PlayerId;
      count: number;
      reason: 'setup' | 'turn' | 'effect' | 'refill';
    }
  | { type: 'DECK_RESHUFFLED'; playerId: PlayerId; count: number }
  | { type: 'CARD_PLAYED'; playerId: PlayerId; card: CardInstance }
  | { type: 'PLAYS_GRANTED'; playerId: PlayerId; count: number; playsRemaining: number }
  | { type: 'GUARD_RAISED'; playerId: PlayerId; card: CardInstance; durability: number }
  | {
      type: 'GUARD_DAMAGED';
      ownerId: PlayerId;
      guardUid: string;
      amount: number;
      durability: number;
    }
  | { type: 'GUARD_DESTROYED'; ownerId: PlayerId; card: CardInstance }
  | { type: 'GUARDS_REPAIRED'; playerId: PlayerId }
  | { type: 'DAMAGE_DEALT'; sourceId: PlayerId; targetId: PlayerId; amount: number; hp: number }
  | { type: 'HEALED'; playerId: PlayerId; amount: number; hp: number }
  | { type: 'CARD_DISCARDED'; playerId: PlayerId; card: CardInstance; reason: 'random' | 'cycle' }
  | { type: 'CARD_RECOVERED'; playerId: PlayerId; card: CardInstance }
  | { type: 'TURN_SKIPPED'; playerId: PlayerId }
  | { type: 'PLAYER_KNOCKED_OUT'; playerId: PlayerId; reason: 'damage' | 'left' | 'disconnected' }
  | { type: 'GAME_FINISHED'; winnerId: PlayerId };

export type GameEventType = GameEvent['type'];
