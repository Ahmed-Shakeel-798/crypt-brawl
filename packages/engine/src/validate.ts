import type { PlayChoices } from './actions.js';
import { cardNeeds, type CardDefinition } from './cards.js';
import { findPlayer } from './context.js';
import { gameError, type GameError } from './errors.js';
import type { GameState, PlayerState } from './state.js';

const invalid = (message: string) => gameError('INVALID_CHOICE', message);

function isAliveOpponent(state: GameState, player: PlayerState, id: string): boolean {
  const target = findPlayer(state, id);
  return !!target && !target.knockedOut && target.id !== player.id;
}

/**
 * R-10: check the choices sent with a card against what the card needs.
 * Choices a card does not use are rejected, so clients cannot send junk.
 */
export function validateChoices(
  state: GameState,
  player: PlayerState,
  card: CardDefinition,
  playedUid: string,
  choices: PlayChoices,
): GameError | null {
  const needs = cardNeeds(card);

  if (needs.target) {
    if (choices.target === undefined) return invalid(`${card.name} needs a target opponent`);
    if (!isAliveOpponent(state, player, choices.target)) {
      return invalid('Target must be an opponent who is still in the game');
    }
  } else if (choices.target !== undefined) {
    return invalid(`${card.name} does not take a target`);
  }

  if (needs.hits > 0) {
    const hits = choices.hitTargets;
    if (!hits || hits.length !== needs.hits) {
      return invalid(`${card.name} needs exactly ${needs.hits} hit targets`);
    }
    if (hits.some((id) => !isAliveOpponent(state, player, id))) {
      return invalid('Every hit must target an opponent who is still in the game');
    }
  } else if (choices.hitTargets !== undefined) {
    return invalid(`${card.name} does not take hit targets`);
  }

  if (choices.guardUid !== undefined) {
    if (!needs.guard) return invalid(`${card.name} does not destroy guards`);
    const exists = state.players.some(
      (p) => !p.knockedOut && p.guards.some((g) => g.card.uid === choices.guardUid),
    );
    if (!exists) return invalid('That guard is not in play');
  }

  if (choices.discardUids !== undefined) {
    if (needs.discardUpTo === 0) return invalid(`${card.name} does not discard cards`);
    const uids = choices.discardUids;
    if (uids.length > needs.discardUpTo) {
      return invalid(`${card.name} discards at most ${needs.discardUpTo} cards`);
    }
    if (new Set(uids).size !== uids.length) return invalid('Each card can be discarded once');
    const inHand = new Set(player.hand.map((c) => c.uid));
    if (uids.some((uid) => uid === playedUid || !inHand.has(uid))) {
      return invalid('You can only discard other cards from your hand');
    }
  }

  if (choices.recoverUid !== undefined) {
    if (!needs.recover) return invalid(`${card.name} does not recover cards`);
    const recovered = player.discardPile.find((c) => c.uid === choices.recoverUid);
    if (!recovered) return invalid('That card is not in your discard pile');
    if (needs.recoverExclude.includes(recovered.cardId)) {
      return invalid('That card cannot be recovered');
    }
  }

  return null;
}
