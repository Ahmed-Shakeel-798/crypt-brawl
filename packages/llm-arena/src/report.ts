/**
 * Prints the results of a run.
 *   pnpm --filter @crypt-brawl/llm-arena report <run folder>
 */
import { HERO_IDS } from '@crypt-brawl/engine';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { MatchSummary } from './arena.js';
import { summarize, type Tally } from './summarize.js';

export function readSummaries(dir: string): MatchSummary[] {
  const file = join(dir, 'summary.jsonl');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as MatchSummary);
}

const pct = (t: Tally) =>
  t.games === 0 ? '   n/a' : `${((100 * t.wins) / t.games).toFixed(1)}%`.padStart(6);
const row = (name: string, t: Tally) => `  ${name.padEnd(28)} ${pct(t)}  (${t.wins}/${t.games})`;

export function formatReport(rows: MatchSummary[]): string {
  const r = summarize(rows);
  const out: string[] = [];
  out.push(`Matches: ${r.matches} (${r.finished} finished, ${r.abandoned} abandoned)`);
  out.push(
    `Average length: ${r.avgTurns.toFixed(1)} turns, ${r.avgMatchMinutes.toFixed(1)} min per match`,
  );
  out.push(
    `Model trouble: ${(100 * r.retryRate).toFixed(1)}% of moves needed a retry, ${(100 * r.fallbackRate).toFixed(1)}% fell back to a random move`,
  );
  out.push('\nWin rate by hero (50% = fair in a 2-player match)');
  for (const hero of HERO_IDS) if (r.byHero[hero]) out.push(row(hero, r.byHero[hero]!));
  out.push('\nWin rate by who went first');
  out.push(row('went first', r.firstPlayer));
  out.push('\nWin rate by seat');
  out.push(row('seat 1', r.bySeat[0]), row('seat 2', r.bySeat[1]));
  out.push('\nWin rate by model');
  for (const [model, t] of Object.entries(r.byModel)) out.push(row(model, t));
  out.push('\nHead to head (row beat column)');
  out.push(`  ${''.padEnd(8)}${HERO_IDS.map((h) => h.padStart(8)).join('')}`);
  for (const a of HERO_IDS) {
    out.push(
      `  ${a.padEnd(8)}${HERO_IDS.map((b) => (a === b ? '-' : String(r.headToHead[`${a}>${b}`] ?? 0)).padStart(8)).join('')}`,
    );
  }
  return out.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = resolve(process.argv[2] ?? 'runs/default');
  const rows = readSummaries(dir);
  if (rows.length === 0) {
    console.error(`No matches found in ${dir}/summary.jsonl`);
    process.exit(1);
  }
  console.log(`Run: ${dir}\n`);
  console.log(formatReport(rows));
}
