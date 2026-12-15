/**
 * Balance report: plays many random-bot matches and prints win rates.
 *   pnpm --filter @crypt-brawl/simulator report [matchesPerTable]
 *
 * Random bots play badly, so treat this as a coarse signal (e.g. a hero far from the
 * expected rate), not as proof of balance between skilled players.
 */
import { HERO_IDS, randomInt, seedRng, shuffle, type HeroId } from '@crypt-brawl/engine';
import { CATALOG, HEROES } from '@crypt-brawl/game-data';
import { simulateMatch } from './simulate.js';

const matches = Number(process.argv[2] ?? 20_000);
const pct = (n: number, total: number) => `${((100 * n) / total).toFixed(1)}%`.padStart(6);

for (const playerCount of [2, 3, 4]) {
  const rng = seedRng(`report-${playerCount}`);
  const wins = new Map<HeroId, number>(HERO_IDS.map((id) => [id, 0]));
  const games = new Map<HeroId, number>(HERO_IDS.map((id) => [id, 0]));
  const byTurnOrder = Array<number>(playerCount).fill(0);
  let turns = 0;

  for (let i = 0; i < matches; i++) {
    const heroes = [...HERO_IDS];
    shuffle(rng, heroes);
    const table = heroes.slice(0, playerCount);
    const result = simulateMatch({
      heroes: table,
      seed: `r${playerCount}-${randomInt(rng, 2 ** 31)}-${i}`,
      catalog: CATALOG,
    });
    for (const hero of table) games.set(hero, games.get(hero)! + 1);
    wins.set(result.winnerHero, wins.get(result.winnerHero)! + 1);
    byTurnOrder[result.winnerTurnOrder]! += 1;
    turns += result.turns;
  }

  console.log(
    `\n${playerCount} players — ${matches} matches, expected win rate ${pct(1, playerCount).trim()}`,
  );
  console.log(`  average match length: ${(turns / matches).toFixed(1)} turns`);
  for (const hero of HERO_IDS) {
    console.log(
      `  ${HEROES[hero].name.padEnd(18)} ${pct(wins.get(hero)!, games.get(hero)!)}  (${games.get(hero)} games)`,
    );
  }
  console.log(
    `  by turn order: ${byTurnOrder.map((n, i) => `${i === 0 ? '1st' : i === 1 ? '2nd' : i === 2 ? '3rd' : '4th'} ${pct(n, matches).trim()}`).join(' · ')}`,
  );
}
