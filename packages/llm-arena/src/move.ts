/** Turns a model's JSON answer into a legal game action, or says what was wrong with it. */
import {
  applyAction,
  cardNeeds,
  type GameAction,
  type GameState,
  type PlayChoices,
  type PlayerId,
} from '@crypt-brawl/engine';
import type { Menu } from './prompt.js';

export type ParsedMove =
  | { ok: true; action: GameAction; card: string; repairs: string[]; reasoning: string }
  | { ok: false; message: string };

function extractJson(raw: string): unknown {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error('not JSON');
  }
}

const asNumber = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v.trim()) : v;
  return typeof n === 'number' && Number.isInteger(n) ? n : undefined;
};
const asLabel = (v: unknown): string | undefined =>
  typeof v === 'string' ? v.trim().toLowerCase() : undefined;
const isNone = (v: unknown) => v === undefined || v === null || asLabel(v) === 'none' || v === '';

/**
 * Checks the answer against this turn's menu and the engine's rules (applyAction on the
 * current state). Small mistakes that cannot change the meaning are fixed and listed in
 * `repairs` (so the run can report how often they happen); anything else is an error
 * message that is sent back to the model.
 */
export function parseMove(
  raw: string,
  menu: Menu,
  state: GameState,
  playerId: PlayerId,
): ParsedMove {
  let json: Record<string, unknown>;
  try {
    const parsed = extractJson(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
    json = parsed as Record<string, unknown>;
  } catch {
    return { ok: false, message: 'Your answer was not a JSON object.' };
  }

  const number = asNumber(json.card);
  const picked = number === undefined ? undefined : menu.hand[number - 1];
  if (!picked) {
    return {
      ok: false,
      message: `"card" must be a number from 1 to ${menu.hand.length}, the number of a card in your hand.`,
    };
  }
  const def = menu.catalog.cards[picked.cardId]!;
  const needs = cardNeeds(def);
  const repairs: string[] = [];
  const choices: {
    -readonly [K in keyof PlayChoices]: PlayChoices[K];
  } = {};
  const heroList = [...menu.opponents.keys()].join(', ');

  const opponent = (v: unknown): PlayerId | undefined => {
    const label = asLabel(v);
    return label === undefined ? undefined : menu.opponents.get(label);
  };

  if (needs.target) {
    const target = opponent(json.target);
    if (!target) {
      return { ok: false, message: `${def.name} needs "target" to be one of: ${heroList}.` };
    }
    choices.target = target;
  }

  if (needs.hits > 0) {
    const given = Array.isArray(json.hit_targets) ? json.hit_targets.map(opponent) : [];
    const valid = given.filter((t): t is PlayerId => t !== undefined);
    const fallback = opponent(json.target) ?? valid[0];
    if (!fallback) {
      return {
        ok: false,
        message: `${def.name} needs "hit_targets": ${needs.hits} opponents from: ${heroList}.`,
      };
    }
    while (valid.length < needs.hits) valid.push(fallback);
    if (given.length !== needs.hits) repairs.push('hit_targets count adjusted');
    choices.hitTargets = valid.slice(0, needs.hits);
  }

  if (needs.guard && !isNone(json.guard)) {
    const uid = menu.guards.get(String(asLabel(json.guard)).toUpperCase());
    if (uid) choices.guardUid = uid;
    else repairs.push('unknown guard ignored');
  }

  if (needs.discardUpTo > 0 && Array.isArray(json.discard)) {
    const uids: string[] = [];
    for (const n of json.discard.map(asNumber)) {
      const card = n === undefined ? undefined : menu.hand[n - 1];
      if (card && card.uid !== picked.uid && !uids.includes(card.uid)) uids.push(card.uid);
    }
    if (uids.length > needs.discardUpTo) repairs.push('too many discards trimmed');
    choices.discardUids = uids.slice(0, needs.discardUpTo);
  }

  if (needs.recover && !isNone(json.recover)) {
    const uid = menu.discard.get(String(asLabel(json.recover)).toUpperCase());
    const card = uid
      ? state.players.find((p) => p.id === playerId)?.discardPile.find((c) => c.uid === uid)
      : undefined;
    if (card && !needs.recoverExclude.includes(card.cardId)) choices.recoverUid = card.uid;
    else repairs.push('unrecoverable card ignored');
  }

  const action: GameAction = {
    type: 'PLAY_CARD',
    playerId,
    cardUid: picked.uid,
    choices,
  };
  // The engine is the final judge of legality.
  const result = applyAction(state, action, menu.catalog);
  if (!result.ok) return { ok: false, message: result.error.message };

  return {
    ok: true,
    action,
    card: def.name,
    repairs,
    reasoning: typeof json.reasoning === 'string' ? json.reasoning.trim().slice(0, 400) : '',
  };
}
