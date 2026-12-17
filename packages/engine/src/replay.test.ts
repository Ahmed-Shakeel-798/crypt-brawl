import { describe, expect, it } from 'vitest';
import type { GameAction } from './actions.js';
import { applyAction, createGame } from './engine.js';
import { replayMatch, ReplayError } from './replay.js';
import { TEST_CATALOG as C } from './test-fixtures.js';

const setup = {
  seed: 'replay-test',
  players: [
    { id: 'a', heroId: 'brakka' as const },
    { id: 'b', heroId: 'sella' as const },
  ],
};

/** Plays the first card in hand, targeting the other player, until someone wins. */
function playOut(): { actions: GameAction[]; winner: string } {
  let { state } = createGame(setup, C);
  const actions: GameAction[] = [];
  while (state.status === 'playing') {
    const me = state.players.find((p) => p.id === state.activePlayerId)!;
    const target = state.players.find((p) => p.id !== me.id)!.id;
    const card = me.hand[0]!;
    const needsTarget = card.cardId !== 't.mend2';
    const action: GameAction = {
      type: 'PLAY_CARD',
      playerId: me.id,
      cardUid: card.uid,
      ...(needsTarget ? { choices: { target } } : {}),
    };
    const result = applyAction(state, action, C);
    if (!result.ok) throw new Error(result.error.message);
    actions.push(action);
    state = result.state;
  }
  return { actions, winner: state.winnerId! };
}

describe('replayMatch', () => {
  it('rebuilds a match exactly from its seed and actions', () => {
    const { actions, winner } = playOut();
    const replay = replayMatch(setup, actions, C);
    expect(replay.steps).toHaveLength(actions.length);
    expect(replay.final.winnerId).toBe(winner);
    expect(replayMatch(setup, actions, C)).toEqual(replay);
  });

  it('can rebuild a match part-way through', () => {
    const { actions } = playOut();
    const partial = replayMatch(setup, actions.slice(0, 3), C);
    expect(partial.final.status).toBe('playing');
    expect(partial.steps).toHaveLength(3);
  });

  it('reports which action no longer fits', () => {
    const { actions } = playOut();
    const broken = [...actions];
    broken.splice(1, 1); // drop an action: the next one is now out of turn or out of hand
    expect(() => replayMatch(setup, broken, C)).toThrow(ReplayError);
    try {
      replayMatch(setup, broken, C);
    } catch (error) {
      expect((error as ReplayError).index).toBeGreaterThanOrEqual(1);
    }
  });
});
