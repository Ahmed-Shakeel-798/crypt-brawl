import type { GameAction } from './actions.js';
import type { Catalog } from './cards.js';
import { applyAction, createGame, type GameSetup } from './engine.js';
import type { GameEvent } from './events.js';
import type { GameState } from './state.js';

export interface ReplayStep {
  action: GameAction;
  state: GameState;
  events: GameEvent[];
}

export interface Replay {
  /** State and events right after setup. */
  start: { state: GameState; events: GameEvent[] };
  steps: ReplayStep[];
  final: GameState;
}

export class ReplayError extends Error {
  constructor(
    message: string,
    /** Index into `actions` of the action that failed. */
    readonly index: number,
  ) {
    super(message);
    this.name = 'ReplayError';
  }
}

/**
 * Rebuilds a match from its setup (including the secret seed) and its actions in order.
 * Because the engine is deterministic, this reproduces every shuffle and random discard.
 * Throws ReplayError if an action is rejected, which means the actions don't belong to
 * this setup or the rules have changed since the match was played.
 */
export function replayMatch(
  setup: GameSetup,
  actions: readonly GameAction[],
  catalog: Catalog,
): Replay {
  const start = createGame(setup, catalog);
  const steps: ReplayStep[] = [];
  let state = start.state;
  actions.forEach((action, index) => {
    const result = applyAction(state, action, catalog);
    if (!result.ok) {
      throw new ReplayError(
        `Action ${index + 1} (${action.type} by ${action.playerId}) was rejected: ${result.error.code} ${result.error.message}`,
        index,
      );
    }
    state = result.state;
    steps.push({ action, state, events: result.events });
  });
  return { start, steps, final: state };
}
