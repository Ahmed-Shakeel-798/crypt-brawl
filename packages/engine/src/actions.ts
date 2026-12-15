import type { PlayerId } from './state.js';

/** Choices made when playing a card (R-10). Which ones apply depends on cardNeeds(). */
export interface PlayChoices {
  target?: PlayerId;
  hitTargets?: readonly PlayerId[];
  guardUid?: string;
  discardUids?: readonly string[];
  recoverUid?: string;
}

export type GameAction =
  | { type: 'PLAY_CARD'; playerId: PlayerId; cardUid: string; choices?: PlayChoices }
  | { type: 'FORFEIT'; playerId: PlayerId; reason: 'left' | 'disconnected' };
