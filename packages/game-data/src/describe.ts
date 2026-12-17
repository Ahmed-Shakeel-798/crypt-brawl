import type { GameEvent } from '@crypt-brawl/engine';
import { CARDS } from './cards.js';

const cardName = (cardId: string) => CARDS[cardId]?.name ?? cardId;

export type NameOf = (playerId: string) => string;

/** One line of plain English for an event (action log, replays), or null if not worth showing. */
export function describeEvent(event: GameEvent, name: NameOf): string | null {
  switch (event.type) {
    case 'GAME_STARTED':
      return `The brawl begins. ${name(event.firstPlayerId)} goes first.`;
    case 'TURN_STARTED':
      return `${name(event.playerId)}'s turn.`;
    case 'CARD_PLAYED':
      return `${name(event.playerId)} played ${cardName(event.card.cardId)}.`;
    case 'DAMAGE_DEALT':
      return `${name(event.targetId)} took ${event.amount} damage (${event.hp} HP left).`;
    case 'HEALED':
      return `${name(event.playerId)} healed ${event.amount} (${event.hp} HP).`;
    case 'GUARD_RAISED':
      return `${name(event.playerId)} raised ${cardName(event.card.cardId)} (🛡 ${event.durability}).`;
    case 'GUARD_DAMAGED':
      return event.durability > 0
        ? `${name(event.ownerId)}'s guard absorbed ${event.amount} (🛡 ${event.durability} left).`
        : null;
    case 'GUARD_DESTROYED':
      return `${name(event.ownerId)}'s ${cardName(event.card.cardId)} was destroyed.`;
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
      return `${name(event.playerId)} discarded ${cardName(event.card.cardId)}.`;
    case 'CARD_RECOVERED':
      return `${name(event.playerId)} took ${cardName(event.card.cardId)} back from the grave.`;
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
