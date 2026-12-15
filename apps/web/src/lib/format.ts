import type { GameEvent } from '@crypt-brawl/engine';
import { cardDef } from './cards.js';

export type NameOf = (playerId: string) => string;

/** One line for the action log, or null for events not worth logging. */
export function describeEvent(event: GameEvent, name: NameOf): string | null {
  switch (event.type) {
    case 'GAME_STARTED':
      return `The brawl begins. ${name(event.firstPlayerId)} goes first.`;
    case 'TURN_STARTED':
      return `${name(event.playerId)}'s turn.`;
    case 'CARD_PLAYED':
      return `${name(event.playerId)} played ${cardDef(event.card.cardId).name}.`;
    case 'DAMAGE_DEALT':
      return `${name(event.targetId)} took ${event.amount} damage (${event.hp} HP left).`;
    case 'HEALED':
      return `${name(event.playerId)} healed ${event.amount} (${event.hp} HP).`;
    case 'GUARD_RAISED':
      return `${name(event.playerId)} raised ${cardDef(event.card.cardId).name} (🛡 ${event.durability}).`;
    case 'GUARD_DAMAGED':
      return event.durability > 0
        ? `${name(event.ownerId)}'s guard absorbed ${event.amount} (🛡 ${event.durability} left).`
        : null;
    case 'GUARD_DESTROYED':
      return `${name(event.ownerId)}'s ${cardDef(event.card.cardId).name} was destroyed.`;
    case 'GUARDS_REPAIRED':
      return `${name(event.playerId)} repaired their guards.`;
    case 'PLAYS_GRANTED':
      return null;
    case 'CARDS_DRAWN':
      return event.reason === 'turn' || event.reason === 'setup'
        ? null
        : `${name(event.playerId)} drew ${event.count} card${event.count === 1 ? '' : 's'}.`;
    case 'DECK_RESHUFFLED':
      return `${name(event.playerId)} reshuffled their discard pile.`;
    case 'CARD_DISCARDED':
      return `${name(event.playerId)} discarded ${cardDef(event.card.cardId).name}.`;
    case 'CARD_RECOVERED':
      return `${name(event.playerId)} took ${cardDef(event.card.cardId).name} back from the grave.`;
    case 'TURN_SKIPPED':
      return `${name(event.playerId)} had nothing to play and was skipped.`;
    case 'PLAYER_KNOCKED_OUT':
      return event.reason === 'damage'
        ? `${name(event.playerId)} was knocked out!`
        : event.reason === 'left'
          ? `${name(event.playerId)} left the match.`
          : `${name(event.playerId)} disconnected and forfeited.`;
    case 'GAME_FINISHED':
      return `${name(event.winnerId)} wins!`;
  }
}
