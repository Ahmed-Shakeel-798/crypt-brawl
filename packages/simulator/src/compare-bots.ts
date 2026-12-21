/**
 * Bot against bot: is the heuristic bot actually smarter than the random one?
 *   pnpm --filter @crypt-brawl/simulator bots [matchesPerHero]
 *
 * Two-player matches, heuristic bot against random bot. Every hero plays every
 * other hero (two players can't pick the same one), and the two bots swap seats half the time so neither always goes first.
 * If the heuristic bot is any good, it should win the large majority.
 */
import {
  applyAction,
  createGame,
  HERO_IDS,
  seedRng,
  type Catalog,
  type GameAction,
  type GameState,
  type HeroId,
  type PlayerId,
  type RngState,
} from '@crypt-brawl/engine';
import { CATALOG, HEROES } from '@crypt-brawl/game-data';
import { pathToFileURL } from 'node:url';
import { randomAction } from './bot.js';
import { heuristicAction } from './heuristic-bot.js';

/** Anything that picks a move: the random bot, the heuristic bot, … */
export type Bot = (
  state: GameState,
  catalog: Catalog,
  playerId: PlayerId,
  rng: RngState,
) => GameAction;

export const BOTS = { random: randomAction, heuristic: heuristicAction } satisfies Record<
  string,
  Bot
>;

/** Plays one match with a bot per seat. Returns the winning seat index (0-based). */
export function playMatch(heroes: readonly HeroId[], bots: readonly Bot[], seed: string): number {
  const rng = seedRng(`bots:${seed}`);
  let { state } = createGame(
    { seed, players: heroes.map((heroId, i) => ({ id: `p${i}`, heroId })) },
    CATALOG,
  );
  for (let actions = 0; state.status === 'playing'; actions++) {
    if (actions > 5_000) throw new Error(`seed "${seed}" did not finish`);
    const seat = state.players.findIndex((p) => p.id === state.activePlayerId);
    const action = bots[seat]!(state, CATALOG, state.activePlayerId, rng);
    const result = applyAction(state, action, CATALOG);
    if (!result.ok) throw new Error(`seed "${seed}": ${result.error.message}`);
    state = result.state;
  }
  return state.players.findIndex((p) => p.id === state.winnerId);
}

function main() {
  const perPair = Number(process.argv[2] ?? 100);
  const pct = (n: number, total: number) => `${((100 * n) / total).toFixed(1)}%`;
  let wins = 0;
  let games = 0;
  console.log(`Heuristic bot vs random bot, 2 players, ${perPair} matches per pairing\n`);
  for (const mine of HERO_IDS) {
    let heroWins = 0;
    for (const theirs of HERO_IDS.filter((h) => h !== mine)) {
      for (let i = 0; i < perPair; i++) {
        const swap = i % 2 === 1; // heuristic bot in seat 1 half the time
        const heroes = swap ? [theirs, mine] : [mine, theirs];
        const bots = swap ? [randomAction, heuristicAction] : [heuristicAction, randomAction];
        const winner = playMatch(heroes, bots, `${mine}-${theirs}-${i}`);
        if (winner === (swap ? 1 : 0)) heroWins++;
      }
    }
    const total = perPair * (HERO_IDS.length - 1);
    console.log(`  as ${HEROES[mine].name.padEnd(17)} wins ${pct(heroWins, total)}`);
    wins += heroWins;
    games += total;
  }
  console.log(`\n  overall: heuristic bot wins ${pct(wins, games)} of ${games} matches`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
