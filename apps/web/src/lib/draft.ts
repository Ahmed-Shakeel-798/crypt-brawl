import { cardNeeds, type CardNeeds, type PlayChoices } from '@crypt-brawl/engine';
import { cardDef } from './cards.js';

/** A card the player has picked but not yet played, with the choices made so far. */
export interface PlayDraft {
  cardUid: string;
  cardId: string;
  needs: CardNeeds;
  target: string | null;
  hits: string[];
  guardUid: string | null;
  discardUids: string[];
  recoverUid: string | null;
}

export function startDraft(cardUid: string, cardId: string): PlayDraft {
  return {
    cardUid,
    cardId,
    needs: cardNeeds(cardDef(cardId)),
    target: null,
    hits: [],
    guardUid: null,
    discardUids: [],
    recoverUid: null,
  };
}

/** What still has to be chosen before the card can be played (optional choices excluded). */
export function missingChoice(draft: PlayDraft): string | null {
  if (draft.needs.target && draft.target === null) return 'Choose an opponent';
  if (draft.hits.length < draft.needs.hits) {
    return `Choose an opponent for hit ${draft.hits.length + 1} of ${draft.needs.hits}`;
  }
  return null;
}

/** Applies a tap on an opponent: fills the target, or the next Flurry hit. */
export function chooseOpponent(draft: PlayDraft, playerId: string): PlayDraft {
  if (draft.needs.target) return { ...draft, target: draft.target === playerId ? null : playerId };
  if (draft.hits.length < draft.needs.hits) return { ...draft, hits: [...draft.hits, playerId] };
  return draft;
}

export function toggleGuard(draft: PlayDraft, guardUid: string): PlayDraft {
  if (!draft.needs.guard) return draft;
  return { ...draft, guardUid: draft.guardUid === guardUid ? null : guardUid };
}

export function toggleDiscard(draft: PlayDraft, uid: string): PlayDraft {
  if (draft.needs.discardUpTo === 0 || uid === draft.cardUid) return draft;
  if (draft.discardUids.includes(uid)) {
    return { ...draft, discardUids: draft.discardUids.filter((u) => u !== uid) };
  }
  if (draft.discardUids.length >= draft.needs.discardUpTo) return draft;
  return { ...draft, discardUids: [...draft.discardUids, uid] };
}

export function toggleRecover(draft: PlayDraft, uid: string): PlayDraft {
  if (!draft.needs.recover) return draft;
  return { ...draft, recoverUid: draft.recoverUid === uid ? null : uid };
}

/** The choices to send with `game:play`, including only what the card uses. */
export function toChoices(draft: PlayDraft): PlayChoices {
  const choices: PlayChoices = {};
  if (draft.needs.target && draft.target) choices.target = draft.target;
  if (draft.needs.hits > 0) choices.hitTargets = draft.hits;
  if (draft.needs.guard && draft.guardUid) choices.guardUid = draft.guardUid;
  if (draft.needs.discardUpTo > 0 && draft.discardUids.length > 0) {
    choices.discardUids = draft.discardUids;
  }
  if (draft.needs.recover && draft.recoverUid) choices.recoverUid = draft.recoverUid;
  return choices;
}
