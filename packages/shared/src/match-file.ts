import type { GameAction, GameEvent, HeroId } from '@crypt-brawl/engine';
import { z } from 'zod';

/**
 * A whole match in one JSON file: setup (with the seed), every action and the events it
 * produced. Exported by the replay tool; used as test fixtures that replay against the
 * current rules.
 */
export const MATCH_FILE_FORMAT = 'crypt-brawl-match';
export const MATCH_FILE_VERSION = 1;

export interface MatchFilePlayer {
  seat: number;
  playerId: string;
  displayName: string;
  heroId: HeroId;
  result: 'won' | 'knocked_out' | 'left' | 'disconnected' | null;
}

export interface MatchFile {
  format: typeof MATCH_FILE_FORMAT;
  version: typeof MATCH_FILE_VERSION;
  id: string;
  rulesVersion: string;
  status: 'playing' | 'finished' | 'abandoned';
  roomCode: string;
  seed: string;
  startedAt: string;
  finishedAt: string | null;
  winnerId: string | null;
  turns: number | null;
  players: MatchFilePlayer[];
  /** In order; does not include the setup, which is rebuilt from `seed` and `players`. */
  actions: Array<{ seq: number; at: string; action: GameAction; events: GameEvent[] }>;
  /** Events from setting up the match (shuffles, opening hands, first turn). */
  setupEvents: GameEvent[];
}

const HERO = z.enum(['brakka', 'sella', 'mortis', 'ryn']);

/** Structural check for files read from disk; the engine replay checks the actions themselves. */
export const MatchFileSchema = z.object({
  format: z.literal(MATCH_FILE_FORMAT),
  version: z.literal(MATCH_FILE_VERSION),
  id: z.string(),
  rulesVersion: z.string(),
  status: z.enum(['playing', 'finished', 'abandoned']),
  roomCode: z.string(),
  seed: z.string(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  winnerId: z.string().nullable(),
  turns: z.number().int().nullable(),
  players: z.array(
    z.object({
      seat: z.number().int(),
      playerId: z.string(),
      displayName: z.string(),
      heroId: HERO,
      result: z.enum(['won', 'knocked_out', 'left', 'disconnected']).nullable(),
    }),
  ),
  actions: z.array(
    z.object({
      seq: z.number().int(),
      at: z.string(),
      action: z.looseObject({ type: z.enum(['PLAY_CARD', 'FORFEIT']), playerId: z.string() }),
      events: z.array(z.looseObject({ type: z.string() })),
    }),
  ),
  setupEvents: z.array(z.looseObject({ type: z.string() })),
});

/** Parses and checks a match file. Throws with a readable message if it isn't one. */
export function parseMatchFile(json: unknown): MatchFile {
  return MatchFileSchema.parse(json) as unknown as MatchFile;
}
