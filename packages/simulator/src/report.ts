/**
 * Balance report: plays many matches and prints win rates.
 *   pnpm --filter @crypt-brawl/simulator report [matchesPerTable] [--bot random|heuristic]
 *
 * Every seat is played by the same bot. The random bot (default) plays badly, so its
 * numbers are a coarse signal. The heuristic bot plays sensibly (docs/HEURISTIC_BOT.md),
 * so its numbers are closer to what real players would see.
 */
import { HERO_IDS, randomInt, seedRng, shuffle, type HeroId } from '@crypt-brawl/engine';
import { CATALOG, HEROES } from '@crypt-brawl/game-data';
import { randomAction } from './bot.js';
import { heuristicAction } from './heuristic-bot.js';
import { simulateMatch } from './simulate.js';

const args = process.argv.slice(2);
const botName = args.includes('--bot') ? args[args.indexOf('--bot') + 1] : 'random';
const bot = { random: randomAction, heuristic: heuristicAction }[botName ?? ''];
if (!bot) throw new Error(`Unknown bot "${botName}": use random or heuristic`);
const matches = Number(args.find((a) => /^\d+$/.test(a)) ?? 20_000);
console.log(`Bot: ${botName}`);
const pct = (n: number, total: number) => `${((100 * n) / total).toFixed(1)}%`.padStart(6);

for (const playerCount of [2, 3, 4]) {
  const rng = seedRng(`report-${playerCount}`);
  const wins = new Map<HeroId, number>(HERO_IDS.map((id) => [id, 0]));
  const games = new Map<HeroId, number>(HERO_IDS.map((id) => [id, 0]));
  const byTurnOrder = Array<number>(playerCount).fill(0);
  /** 2 players only: wins[a][b] = matches hero a won against hero b. */
  const versus = new Map<string, number>();
  let turns = 0;

  for (let i = 0; i < matches; i++) {
    const heroes = [...HERO_IDS];
    shuffle(rng, heroes);
    const table = heroes.slice(0, playerCount);
    const result = simulateMatch({
      heroes: table,
      seed: `r${playerCount}-${randomInt(rng, 2 ** 31)}-${i}`,
      catalog: CATALOG,
      bot,
    });
    for (const hero of table) games.set(hero, games.get(hero)! + 1);
    wins.set(result.winnerHero, wins.get(result.winnerHero)! + 1);
    byTurnOrder[result.winnerTurnOrder]! += 1;
    if (playerCount === 2) {
      const loser = table.find((h) => h !== result.winnerHero)!;
      const key = `${result.winnerHero}>${loser}`;
      versus.set(key, (versus.get(key) ?? 0) + 1);
    }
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

  if (playerCount === 2) {
    console.log("  head to head (row hero's win rate against column hero):");
    const short = (h: HeroId) => HEROES[h].name.split(' ')[0]!.padStart(8);
    console.log(`  ${''.padEnd(18)}${HERO_IDS.map(short).join('')}`);
    for (const a of HERO_IDS) {
      const cells = HERO_IDS.map((b) => {
        if (a === b) return '       —';
        const won = versus.get(`${a}>${b}`) ?? 0;
        const lost = versus.get(`${b}>${a}`) ?? 0;
        return pct(won, won + lost).padStart(8);
      });
      console.log(`  ${HEROES[a].name.padEnd(18)}${cells.join('')}`);
    }
  }
}
