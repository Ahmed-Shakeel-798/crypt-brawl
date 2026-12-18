import type { GameEvent } from '@crypt-brawl/engine';
import type { SoundName } from './sfx.js';

export interface Cue {
  sound: SoundName;
  /** Milliseconds after the batch arrives. */
  delayMs: number;
}

/** Gap between consecutive sounds, so a play reads as a short sequence. */
const STEP_MS = 110;
/** Extra pause before sounds that announce something (your turn, the result). */
const PAUSE_MS: Partial<Record<SoundName, number>> = {
  yourTurn: 300,
  knockout: 150,
  victory: 450,
  defeat: 450,
};
/** The same sound at most this often per batch (e.g. a hit on every opponent). */
const REPEAT_LIMIT = 2;
/** At most this many sounds per batch, so big turns don't turn into noise. */
const CUE_LIMIT = 8;
/** Announcements that are never dropped by the limits above. */
const ALWAYS: ReadonlySet<SoundName> = new Set(['yourTurn', 'knockout', 'victory', 'defeat']);

function soundFor(event: GameEvent, me: string | null, destroyed: Set<string>): SoundName | null {
  switch (event.type) {
    case 'GAME_STARTED':
      return 'start';
    case 'TURN_STARTED':
      return event.playerId === me ? 'yourTurn' : null;
    case 'CARD_PLAYED':
      return 'play';
    case 'PLAYS_GRANTED':
      return 'surge';
    case 'GUARD_RAISED':
    case 'GUARDS_REPAIRED':
      return 'guardUp';
    case 'GUARD_DAMAGED':
      // A guard that breaks in the same play only gets the shatter.
      return destroyed.has(event.guardUid) ? null : 'clang';
    case 'GUARD_DESTROYED':
      return 'shatter';
    case 'DAMAGE_DEALT':
      return event.targetId === me ? 'hurt' : 'hit';
    case 'HEALED':
      return 'heal';
    case 'CARDS_DRAWN':
      // Setup and turn draws happen every turn; only card effects get a sound.
      return event.reason === 'effect' ? 'draw' : null;
    case 'CARD_DISCARDED':
    case 'CARD_RECOVERED':
      return 'draw';
    case 'DECK_RESHUFFLED':
      return 'shuffle';
    case 'PLAYER_KNOCKED_OUT':
      return 'knockout';
    case 'GAME_FINISHED':
      return event.winnerId === me ? 'victory' : 'defeat';
    case 'TURN_SKIPPED':
      return null;
  }
}

/** The sounds for one batch of game events, as heard by player `me`. */
export function cuesFor(events: readonly GameEvent[], me: string | null): Cue[] {
  const destroyed = new Set(
    events.flatMap((e) => (e.type === 'GUARD_DESTROYED' ? [e.card.uid] : [])),
  );
  const cues: Cue[] = [];
  const counts = new Map<SoundName, number>();
  let at = 0;
  for (const event of events) {
    const sound = soundFor(event, me, destroyed);
    if (!sound) continue;
    const count = counts.get(sound) ?? 0;
    if (!ALWAYS.has(sound) && (cues.length >= CUE_LIMIT || count >= REPEAT_LIMIT)) continue;
    counts.set(sound, count + 1);
    if (cues.length > 0) at += STEP_MS + (PAUSE_MS[sound] ?? 0);
    cues.push({ sound, delayMs: at });
  }
  return cues;
}
