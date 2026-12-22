/** Plays one match between two Players and records everything about it. */
import {
  applyAction,
  createGame,
  type GameEvent,
  type GameState,
  type HeroId,
} from '@crypt-brawl/engine';
import { CATALOG, describeEvent, HEROES, RULES_VERSION } from '@crypt-brawl/game-data';
import { MATCH_FILE_FORMAT, MATCH_FILE_VERSION, type MatchFile } from '@crypt-brawl/shared';
import type { MoveTrace, Player } from './players.js';

export interface MatchInput {
  /** Unique within a run; also the file name. */
  id: string;
  seed: string;
  /** Hero per seat. */
  heroes: readonly HeroId[];
  /** Player per seat, same order as `heroes`. */
  players: readonly Player[];
  /** A match still going after this many plays is abandoned (models can stall each other). */
  maxActions?: number;
  /** Called after every play, for progress output. */
  onMove?: (move: MoveRecord) => void;
}

/** One line of moves.jsonl. */
export interface MoveRecord extends MoveTrace {
  matchId: string;
  seq: number;
  turn: number;
  seat: number;
  hero: HeroId;
  model: string;
  /** HP of every seat before the move, in seat order. */
  hpBefore: number[];
}

/** One line of summary.jsonl. */
export interface MatchSummary {
  id: string;
  seed: string;
  rulesVersion: string;
  status: 'finished' | 'abandoned';
  heroes: HeroId[];
  models: string[];
  firstSeat: number;
  winnerSeat: number | null;
  winnerHero: HeroId | null;
  winnerModel: string | null;
  turns: number;
  actions: number;
  fallbacks: number;
  retries: number;
  repairs: number;
  durationMs: number;
}

export interface MatchOutput {
  matchFile: MatchFile;
  moves: MoveRecord[];
  summary: MatchSummary;
}

export async function playLlmMatch(input: MatchInput): Promise<MatchOutput> {
  const { id, seed, heroes, players, maxActions = 400 } = input;
  const playerIds = heroes.map((_, i) => `p${i + 1}`);
  const start = createGame(
    { seed, players: heroes.map((heroId, i) => ({ id: playerIds[i]!, heroId })) },
    CATALOG,
  );
  const firstName = (heroId: HeroId) => HEROES[heroId].name.split(' ')[0]!;
  const nameOf = (playerId: string) => {
    const seat = playerIds.indexOf(playerId);
    return firstName(heroes[seat]!);
  };

  let state: GameState = start.state;
  const firstSeat = playerIds.indexOf(state.activePlayerId);
  const log: string[] = [];
  const remember = (events: readonly GameEvent[]) => {
    for (const event of events) {
      const line = describeEvent(event, nameOf);
      if (line) log.push(line);
    }
  };
  remember(start.events);
  /** How much of `log` each seat has already been shown. */
  const seen = playerIds.map(() => log.length);

  const startedAt = new Date();
  const actions: MatchFile['actions'] = [];
  const moves: MoveRecord[] = [];

  while (state.status === 'playing' && actions.length < maxActions) {
    const seat = playerIds.indexOf(state.activePlayerId);
    const player = players[seat]!;
    const recent = log.slice(seen[seat]!).slice(-14);
    const hpBefore = state.players.map((p) => p.hp);
    const { action, trace } = await player.choose({
      state,
      catalog: CATALOG,
      playerId: state.activePlayerId,
      recent,
      matchSeed: seed,
      seq: actions.length + 1,
    });
    const result = applyAction(state, action, CATALOG);
    if (!result.ok) {
      throw new Error(
        `${id}: ${player.label} produced a move the engine rejected: ${result.error.message}`,
      );
    }
    const record: MoveRecord = {
      ...trace,
      matchId: id,
      seq: actions.length + 1,
      turn: state.turnNumber,
      seat,
      hero: heroes[seat]!,
      model: player.label,
      hpBefore,
    };
    moves.push(record);
    input.onMove?.(record);
    actions.push({
      seq: actions.length + 1,
      at: new Date().toISOString(),
      action,
      events: result.events,
    });
    state = result.state;
    remember(result.events);
    seen[seat] = log.length;
  }

  const finished = state.status === 'finished';
  const winnerSeat = finished ? playerIds.indexOf(state.winnerId!) : null;
  const finishedAt = new Date();
  const matchFile: MatchFile = {
    format: MATCH_FILE_FORMAT,
    version: MATCH_FILE_VERSION,
    id,
    rulesVersion: RULES_VERSION,
    status: finished ? 'finished' : 'abandoned',
    roomCode: 'LLMBR',
    seed,
    startedAt: startedAt.toISOString(),
    finishedAt: finished ? finishedAt.toISOString() : null,
    winnerId: state.winnerId,
    turns: finished ? state.turnNumber : null,
    players: playerIds.map((playerId, seat) => ({
      seat,
      playerId,
      displayName: `${firstName(heroes[seat]!)} (${players[seat]!.label})`,
      heroId: heroes[seat]!,
      result: !finished ? null : seat === winnerSeat ? 'won' : 'knocked_out',
    })),
    setupEvents: start.events,
    actions,
  };

  return {
    matchFile,
    moves,
    summary: {
      id,
      seed,
      rulesVersion: RULES_VERSION,
      status: finished ? 'finished' : 'abandoned',
      heroes: [...heroes],
      models: players.map((p) => p.label),
      firstSeat,
      winnerSeat,
      winnerHero: winnerSeat === null ? null : heroes[winnerSeat]!,
      winnerModel: winnerSeat === null ? null : players[winnerSeat]!.label,
      turns: state.turnNumber,
      actions: actions.length,
      fallbacks: moves.filter((m) => m.fallback).length,
      retries: moves.reduce((n, m) => n + Math.max(0, m.attempts - 1), 0),
      repairs: moves.reduce((n, m) => n + m.repairs.length, 0),
      durationMs: finishedAt.getTime() - startedAt.getTime(),
    },
  };
}
