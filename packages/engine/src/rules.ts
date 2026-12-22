/**
 * Bump when a rules change can make an old match replay differently (turn flow, damage,
 * effects). Stored with every match so replays know which rules they were played under.
 */
export const ENGINE_VERSION = 2;

/**
 * Numeric constants from docs/GAME_RULES.md. The engine reads every rule number
 * from here so a rules change is a one-line edit.
 */
export const RULES = {
  /** R-3.1 */
  minPlayers: 2,
  /** R-3.1 */
  maxPlayers: 4,
  /** R-3.2 */
  startingHp: 10,
  /** R-3.2 */
  maxHp: 10,
  /** R-3.3 */
  openingHandSize: 3,
  /** R-5.1 */
  drawsPerTurn: 1,
  /** R-5.1: in a 2-player match the first player skips the draw on the very first turn. */
  firstTurnDrawsTwoPlayer: 0,
  /** R-5.1 */
  playsPerTurn: 1,
  /** R-6.1 */
  emptyHandRefill: 2,
  /** Catalog: every hero deck has this many cards. */
  deckSize: 30,
  /** R-9.3, in milliseconds. */
  forfeitTimeoutMs: 60_000,
} as const;

export type Rules = typeof RULES;
