import { applyAction, createGame, seedRng, type HeroId } from '@crypt-brawl/engine';
import { CATALOG, HEROES, RULES_VERSION } from '@crypt-brawl/game-data';
import { MATCH_FILE_FORMAT, MATCH_FILE_VERSION, type MatchFile } from '@crypt-brawl/shared';
import { randomAction } from './bot.js';

/** Plays a random-bot match and returns it as a match file (the replay tool's format). */
export function recordMatch(heroes: readonly HeroId[], seed: string): MatchFile {
  const players = heroes.map((heroId, i) => ({ id: `player-${i + 1}`, heroId }));
  const start = createGame({ seed, players }, CATALOG);
  const botRng = seedRng(`bot:${seed}`);
  const at = new Date('2026-01-01T00:00:00Z').toISOString();
  let state = start.state;
  const actions: MatchFile['actions'] = [];
  while (state.status === 'playing') {
    const action = randomAction(state, CATALOG, state.activePlayerId, botRng);
    const result = applyAction(state, action, CATALOG);
    if (!result.ok) throw new Error(`${seed}: ${result.error.message}`);
    actions.push({ seq: actions.length + 1, at, action, events: result.events });
    state = result.state;
  }
  return {
    format: MATCH_FILE_FORMAT,
    version: MATCH_FILE_VERSION,
    id: `fixture-${seed}`,
    rulesVersion: RULES_VERSION,
    status: 'finished',
    roomCode: 'FIXTR',
    seed,
    startedAt: at,
    finishedAt: at,
    winnerId: state.winnerId,
    turns: state.turnNumber,
    players: players.map((p, seat) => ({
      seat,
      playerId: p.id,
      displayName: HEROES[p.heroId].name.split(' ')[0]!,
      heroId: p.heroId,
      result: p.id === state.winnerId ? 'won' : 'knocked_out',
    })),
    setupEvents: start.events,
    actions,
  };
}
