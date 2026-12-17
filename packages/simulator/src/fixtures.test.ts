import { replayMatch } from '@crypt-brawl/engine';
import { CATALOG, RULES_VERSION } from '@crypt-brawl/game-data';
import { parseMatchFile } from '@crypt-brawl/shared';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Golden replays: every match file in fixtures/matches is replayed with the current engine
 * and must produce exactly the recorded events. Files from older rules versions are skipped;
 * re-record the generated ones with `pnpm --filter @crypt-brawl/simulator fixtures`.
 * Real matches exported with the server's replay tool can be dropped in the same folder.
 */
const dir = new URL('../fixtures/matches/', import.meta.url);
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((name) => ({
    name,
    match: parseMatchFile(JSON.parse(readFileSync(new URL(name, dir), 'utf8'))),
  }));

describe('recorded matches still replay exactly', () => {
  it('has fixtures for the current rules', () => {
    expect(
      files.filter((f) => f.match.rulesVersion === RULES_VERSION).length,
    ).toBeGreaterThanOrEqual(3);
  });

  for (const { name, match } of files) {
    const current = match.rulesVersion === RULES_VERSION;
    it.skipIf(!current)(
      `${name} (${match.players.length} players, ${match.actions.length} actions)`,
      () => {
        const replay = replayMatch(
          {
            seed: match.seed,
            players: [...match.players]
              .sort((a, b) => a.seat - b.seat)
              .map((p) => ({ id: p.playerId, heroId: p.heroId })),
          },
          match.actions.map((a) => a.action),
          CATALOG,
        );
        expect(replay.start.events).toEqual(match.setupEvents);
        replay.steps.forEach((step, i) => {
          expect(step.events, `action ${match.actions[i]!.seq}`).toEqual(match.actions[i]!.events);
        });
        if (match.status === 'finished') expect(replay.final.winnerId).toBe(match.winnerId);
      },
    );
  }
});
