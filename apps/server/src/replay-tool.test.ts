import { createGame, applyAction, type GameAction } from '@crypt-brawl/engine';
import { CATALOG, RULES_VERSION } from '@crypt-brawl/game-data';
import type { MatchFile } from '@crypt-brawl/shared';
import { describe, expect, it } from 'vitest';
import { canonical, replayReport } from './replay-tool.js';

/** Builds a small, genuine match file by playing a few strikes. */
function recordedFile(): MatchFile {
  const players = [
    { id: 'p-ana', heroId: 'sella' as const },
    { id: 'p-ben', heroId: 'mortis' as const },
  ];
  const start = createGame({ seed: 'tool', players }, CATALOG);
  let state = start.state;
  const actions: MatchFile['actions'] = [];
  for (let seq = 1; seq <= 6 && state.status === 'playing'; seq++) {
    const me = state.players.find((p) => p.id === state.activePlayerId)!;
    const target = state.players.find((p) => p.id !== me.id)!.id;
    const card = me.hand[0]!;
    const def = CATALOG.cards[card.cardId]!;
    const needsTarget = def.effects.some((e) => ['STRIKE', 'LEECH', 'GUARD_SLAM'].includes(e.type));
    const action: GameAction = {
      type: 'PLAY_CARD',
      playerId: me.id,
      cardUid: card.uid,
      ...(needsTarget ? { choices: { target } } : {}),
    };
    const result = applyAction(state, action, CATALOG);
    if (!result.ok) continue;
    state = result.state;
    actions.push({
      seq: actions.length + 1,
      at: new Date(0).toISOString(),
      action,
      events: result.events,
    });
  }
  return {
    format: 'crypt-brawl-match',
    version: 1,
    id: 'test',
    rulesVersion: RULES_VERSION,
    status: 'playing',
    roomCode: 'ABCDE',
    seed: 'tool',
    startedAt: new Date(0).toISOString(),
    finishedAt: null,
    winnerId: null,
    turns: null,
    players: players.map((p, seat) => ({
      seat,
      playerId: p.id,
      displayName: seat ? 'Ben' : 'Ana',
      heroId: p.heroId,
      result: null,
    })),
    setupEvents: start.events,
    actions,
  };
}

describe('replayReport', () => {
  it('confirms a faithful recording and writes a play-by-play', () => {
    const report = replayReport(recordedFile());
    expect(report.problems).toEqual([]);
    expect(report.matches).toBe(true);
    expect(report.lines.join('\n')).toMatch(/The brawl begins\. (Ana|Ben) goes first\./);
  });

  it('ignores object key order (PostgreSQL jsonb reorders keys)', () => {
    const file = recordedFile();
    const reversed = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(reversed)
        : v && typeof v === 'object'
          ? Object.fromEntries(
              Object.entries(v)
                .reverse()
                .map(([k, x]) => [k, reversed(x)]),
            )
          : v;
    file.setupEvents = reversed(file.setupEvents) as MatchFile['setupEvents'];
    expect(replayReport(file).matches).toBe(true);
    expect(canonical({ b: 1, a: [{ d: 1, c: 2 }] })).toBe(canonical({ a: [{ c: 2, d: 1 }], b: 1 }));
  });

  it('flags a recording that the engine no longer reproduces', () => {
    const file = recordedFile();
    file.actions[0]!.events = [];
    const report = replayReport(file);
    expect(report.matches).toBe(false);
    expect(report.problems).toContain('Action 1 produced different events than recorded.');
  });

  it('reports an action that no longer fits instead of crashing', () => {
    const file = recordedFile();
    file.actions.splice(0, 1);
    const report = replayReport(file);
    expect(report.matches).toBe(false);
    expect(report.problems[0]).toMatch(/Replay stopped at action 1/);
  });

  it('warns, without failing, when the match was played under other rules', () => {
    const file = { ...recordedFile(), rulesVersion: 'engine-0+cards-v1' };
    const report = replayReport(file);
    expect(report.matches).toBe(true);
    expect(report.problems[0]).toMatch(/Recorded under rules engine-0\+cards-v1/);
  });
});
