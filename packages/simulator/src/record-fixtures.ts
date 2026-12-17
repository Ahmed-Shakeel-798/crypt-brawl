/**
 * Re-records the generated replay fixtures under the current rules:
 *   pnpm --filter @crypt-brawl/simulator fixtures
 * Run this after a deliberate rules or card change (and bump RULES_VERSION).
 */
import { writeFileSync } from 'node:fs';
import { recordMatch } from './record.js';

const dir = new URL('../fixtures/matches/', import.meta.url);
const tables = [
  { name: 'generated-2p', heroes: ['brakka', 'ryn'] as const },
  { name: 'generated-3p', heroes: ['sella', 'mortis', 'ryn'] as const },
  { name: 'generated-4p', heroes: ['ryn', 'brakka', 'sella', 'mortis'] as const },
];
for (const { name, heroes } of tables) {
  const match = recordMatch(heroes, name);
  writeFileSync(new URL(`${name}.json`, dir), JSON.stringify(match, null, 1) + '\n');
  console.log(`${name}: ${match.actions.length} actions, ${match.turns} turns`);
}
