import type { HeroId } from '@crypt-brawl/engine';
import type { MatchSummary } from './arena.js';

export interface Tally {
  games: number;
  wins: number;
}

export interface RunReport {
  matches: number;
  finished: number;
  abandoned: number;
  avgTurns: number;
  /** Per hero: matches played and won. */
  byHero: Record<string, Tally>;
  /** Did going first matter? */
  firstPlayer: Tally;
  /** Seat 0 or seat 1 (seat order, not turn order). */
  bySeat: [Tally, Tally];
  byModel: Record<string, Tally>;
  /** "a>b" = matches hero a won against hero b. */
  headToHead: Record<string, number>;
  fallbackRate: number;
  retryRate: number;
  avgMatchMinutes: number;
}

const tally = (): Tally => ({ games: 0, wins: 0 });

/** The numbers worth looking at after a night of matches. Only finished matches count for wins. */
export function summarize(rows: readonly MatchSummary[]): RunReport {
  const report: RunReport = {
    matches: rows.length,
    finished: 0,
    abandoned: 0,
    avgTurns: 0,
    byHero: {},
    firstPlayer: tally(),
    bySeat: [tally(), tally()],
    byModel: {},
    headToHead: {},
    fallbackRate: 0,
    retryRate: 0,
    avgMatchMinutes: 0,
  };
  let moves = 0;
  let fallbacks = 0;
  let retries = 0;
  let turns = 0;
  let duration = 0;

  for (const row of rows) {
    moves += row.actions;
    fallbacks += row.fallbacks;
    retries += row.retries;
    duration += row.durationMs;
    if (row.status !== 'finished' || row.winnerSeat === null) {
      report.abandoned++;
      continue;
    }
    report.finished++;
    turns += row.turns;
    row.heroes.forEach((hero: HeroId, seat) => {
      const t = (report.byHero[hero] ??= tally());
      t.games++;
      if (seat === row.winnerSeat) t.wins++;
      const s = report.bySeat[seat as 0 | 1];
      s.games++;
      if (seat === row.winnerSeat) s.wins++;
      const m = (report.byModel[row.models[seat]!] ??= tally());
      m.games++;
      if (seat === row.winnerSeat) m.wins++;
    });
    report.firstPlayer.games++;
    if (row.winnerSeat === row.firstSeat) report.firstPlayer.wins++;
    const loser = row.heroes[row.winnerSeat === 0 ? 1 : 0]!;
    const key = `${row.winnerHero}>${loser}`;
    report.headToHead[key] = (report.headToHead[key] ?? 0) + 1;
  }

  report.avgTurns = report.finished ? turns / report.finished : 0;
  report.fallbackRate = moves ? fallbacks / moves : 0;
  report.retryRate = moves ? retries / moves : 0;
  report.avgMatchMinutes = rows.length ? duration / rows.length / 60_000 : 0;
  return report;
}
