import {
  applyAction,
  createGame,
  seedRng,
  type Catalog,
  type GameAction,
  type GameState,
  type HeroId,
  type PlayerId,
  type RngState,
} from '@crypt-brawl/engine';
import { randomAction } from './bot.js';
import { checkInvariants } from './invariants.js';

export interface MatchOptions {
  /** Heroes in seat order; player ids are `p0`, `p1`, … */
  heroes: readonly HeroId[];
  seed: string;
  catalog: Catalog;
  /** Check invariants after every action (slower). */
  checkInvariants?: boolean;
  /** Abort if a match runs longer than this many actions. */
  maxActions?: number;
  /** Who picks every seat's moves. Defaults to the random bot. */
  bot?: (state: GameState, catalog: Catalog, playerId: PlayerId, rng: RngState) => GameAction;
}

export interface MatchResult {
  winnerHero: HeroId;
  /** Seat index of the winner relative to the first player (0 = went first). */
  winnerTurnOrder: number;
  turns: number;
  actions: number;
}

export function simulateMatch(options: MatchOptions): MatchResult {
  const { heroes, seed, catalog, maxActions = 5_000, bot = randomAction } = options;
  const botRng = seedRng(`bot:${seed}`);
  let { state } = createGame(
    { seed, players: heroes.map((heroId, i) => ({ id: `p${i}`, heroId })) },
    catalog,
  );
  const firstSeat = state.players.findIndex((p) => p.id === state.activePlayerId);
  const check = () => {
    if (!options.checkInvariants) return;
    const problems = checkInvariants(state);
    if (problems.length > 0) {
      throw new Error(`seed "${seed}", turn ${state.turnNumber}: ${problems.join('; ')}`);
    }
  };
  check();

  let actions = 0;
  while (state.status === 'playing') {
    if (++actions > maxActions)
      throw new Error(`seed "${seed}" did not finish in ${maxActions} actions`);
    const action = bot(state, catalog, state.activePlayerId, botRng);
    const result = applyAction(state, action, catalog);
    if (!result.ok) {
      throw new Error(
        `seed "${seed}": bot action rejected: ${result.error.code} ${result.error.message}`,
      );
    }
    state = result.state;
    check();
    if (options.checkInvariants) {
      const finished = result.events.filter((e) => e.type === 'GAME_FINISHED');
      const shouldFinish = state.status === 'finished';
      if (
        finished.length !== (shouldFinish ? 1 : 0) ||
        (shouldFinish && result.events.at(-1)?.type !== 'GAME_FINISHED')
      ) {
        throw new Error(
          `seed "${seed}": GAME_FINISHED must be the single last event of the final action`,
        );
      }
    }
  }

  const winnerSeat = state.players.findIndex((p) => p.id === state.winnerId);
  const seats = state.players.length;
  return {
    winnerHero: state.players[winnerSeat]!.heroId,
    winnerTurnOrder: (winnerSeat - firstSeat + seats) % seats,
    turns: state.turnNumber,
    actions,
  };
}
