import { replayMatch, ReplayError, type GameEvent } from '@crypt-brawl/engine';
import { CATALOG, describeEvent, RULES_VERSION } from '@crypt-brawl/game-data';
import type { MatchFile } from '@crypt-brawl/shared';

/** JSON with object keys sorted, so key order (which PostgreSQL's jsonb changes) doesn't matter. */
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)),
        )
      : v,
  );
}

export interface ReplayReport {
  /** True if every replayed event matched the recorded one. */
  matches: boolean;
  /** Human-readable play-by-play. */
  lines: string[];
  problems: string[];
}

/**
 * Replays a recorded match with the current engine, checks the result against what was
 * recorded, and writes a play-by-play.
 */
export function replayReport(file: MatchFile): ReplayReport {
  const names = new Map(file.players.map((p) => [p.playerId, p.displayName]));
  const name = (id: string) => names.get(id) ?? id.slice(0, 8);
  const lines: string[] = [];
  const problems: string[] = [];
  const describe = (events: GameEvent[]) =>
    events.map((e) => describeEvent(e, name)).filter((t): t is string => t !== null);

  lines.push(
    `Match ${file.id} · room ${file.roomCode} · ${file.status} · rules ${file.rulesVersion}`,
    `Players: ${file.players.map((p) => `${p.displayName} (${p.heroId})`).join(', ')}`,
    '',
  );
  if (file.rulesVersion !== RULES_VERSION) {
    problems.push(
      `Recorded under rules ${file.rulesVersion}; this build is ${RULES_VERSION}. Differences are expected.`,
    );
  }

  const setup = {
    seed: file.seed,
    players: [...file.players]
      .sort((a, b) => a.seat - b.seat)
      .map((p) => ({ id: p.playerId, heroId: p.heroId })),
  };
  let replay;
  try {
    replay = replayMatch(
      setup,
      file.actions.map((a) => a.action),
      CATALOG,
    );
  } catch (error) {
    const index = error instanceof ReplayError ? error.index : -1;
    problems.push(`Replay stopped at action ${index + 1}: ${(error as Error).message}`);
    return { matches: false, lines, problems };
  }

  const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
  if (!same(replay.start.events, file.setupEvents))
    problems.push('Setup differs from the recording.');
  lines.push(...describe(replay.start.events).map((t) => `      ${t}`));
  replay.steps.forEach((step, i) => {
    const recorded = file.actions[i]!;
    const mark = same(step.events, recorded.events) ? ' ' : '!';
    if (mark === '!')
      problems.push(`Action ${recorded.seq} produced different events than recorded.`);
    describe(step.events).forEach((text, j) => {
      lines.push(`${j === 0 ? String(recorded.seq).padStart(4) : '    '}${mark} ${text}`);
    });
  });

  const final = replay.final;
  lines.push('');
  if (final.status === 'finished') {
    lines.push(`Winner: ${name(final.winnerId!)} after ${final.turnNumber} turns.`);
    if (file.winnerId !== null && file.winnerId !== final.winnerId) {
      problems.push(`Recorded winner was ${name(file.winnerId)}.`);
    }
  } else {
    lines.push(
      `Still in progress at turn ${final.turnNumber}; ${name(final.activePlayerId)} to play.`,
    );
  }
  return {
    matches: problems.filter((p) => !p.startsWith('Recorded under')).length === 0,
    lines,
    problems,
  };
}
