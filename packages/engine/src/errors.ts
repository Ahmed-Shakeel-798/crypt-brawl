export type GameErrorCode =
  | 'GAME_OVER'
  | 'UNKNOWN_PLAYER'
  | 'PLAYER_KNOCKED_OUT'
  | 'NOT_YOUR_TURN'
  | 'CARD_NOT_IN_HAND'
  | 'INVALID_CHOICE';

export interface GameError {
  code: GameErrorCode;
  message: string;
}

export const gameError = (code: GameErrorCode, message: string): GameError => ({ code, message });
