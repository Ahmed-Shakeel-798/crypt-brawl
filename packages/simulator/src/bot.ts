import {
  alivePlayers,
  cardNeeds,
  randomInt,
  type Catalog,
  type GameAction,
  type GameState,
  type PlayChoices,
  type PlayerId,
  type RngState,
} from '@crypt-brawl/engine';

function pick<T>(rng: RngState, items: readonly T[]): T {
  const item = items[randomInt(rng, items.length)];
  if (item === undefined) throw new Error('pick() from an empty list');
  return item;
}

/**
 * A bot that plays a random card from its hand with random legal choices.
 * It exists to exercise the engine, not to play well.
 */
export function randomAction(
  state: GameState,
  catalog: Catalog,
  playerId: PlayerId,
  rng: RngState,
): GameAction {
  const self = state.players.find((p) => p.id === playerId);
  if (!self || self.hand.length === 0) throw new Error(`${playerId} has no card to play`);

  const card = pick(rng, self.hand);
  const def = catalog.cards[card.cardId];
  if (!def) throw new Error(`Unknown card ${card.cardId}`);
  const needs = cardNeeds(def);
  const opponents = alivePlayers(state).filter((p) => p.id !== playerId);
  const choices: PlayChoices = {};

  if (needs.target) choices.target = pick(rng, opponents).id;
  if (needs.hits > 0) {
    choices.hitTargets = Array.from({ length: needs.hits }, () => pick(rng, opponents).id);
  }
  if (needs.guard) {
    const guards = opponents.flatMap((p) => p.guards);
    if (guards.length > 0) choices.guardUid = pick(rng, guards).card.uid;
  }
  if (needs.discardUpTo > 0) {
    const others = self.hand.filter((c) => c.uid !== card.uid);
    const count = randomInt(rng, Math.min(needs.discardUpTo, others.length) + 1);
    const pool = [...others];
    choices.discardUids = Array.from({ length: count }, () => {
      const [taken] = pool.splice(randomInt(rng, pool.length), 1);
      return taken!.uid;
    });
  }
  if (needs.recover) {
    const eligible = self.discardPile.filter((c) => !needs.recoverExclude.includes(c.cardId));
    if (eligible.length > 0) choices.recoverUid = pick(rng, eligible).uid;
  }

  return { type: 'PLAY_CARD', playerId, cardUid: card.uid, choices };
}
