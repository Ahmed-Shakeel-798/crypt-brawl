import { describe, expect, it } from 'vitest';
import {
  chooseOpponent,
  missingChoice,
  startDraft,
  toChoices,
  toggleDiscard,
  toggleGuard,
  toggleRecover,
} from './draft.js';

describe('play drafts', () => {
  it('needs a target for a strike, and toggles it', () => {
    let d = startDraft('c1', 'sella.firebolt');
    expect(missingChoice(d)).toBe('Choose an opponent');
    d = chooseOpponent(d, 'p2');
    expect(missingChoice(d)).toBeNull();
    expect(toChoices(d)).toEqual({ target: 'p2' });
    expect(chooseOpponent(d, 'p2').target).toBeNull();
  });

  it('plays basic cards with no choices', () => {
    const d = startDraft('c1', 'sella.warm-hearth');
    expect(missingChoice(d)).toBeNull();
    expect(toChoices(d)).toEqual({});
  });

  it('collects three Flurry hits, which may repeat', () => {
    let d = startDraft('c1', 'ryn.flurry');
    expect(missingChoice(d)).toMatch(/hit 1 of 3/);
    for (const id of ['p2', 'p3', 'p2']) d = chooseOpponent(d, id);
    expect(missingChoice(d)).toBeNull();
    expect(chooseOpponent(d, 'p3').hits).toHaveLength(3);
    expect(toChoices(d)).toEqual({ hitTargets: ['p2', 'p3', 'p2'] });
  });

  it('makes the Melt Armor guard optional', () => {
    let d = startDraft('c1', 'sella.melt-armor');
    expect(missingChoice(d)).toBeNull();
    expect(toChoices(d)).toEqual({});
    d = toggleGuard(d, 'g1');
    expect(toChoices(d)).toEqual({ guardUid: 'g1' });
    expect(toggleGuard(d, 'g1').guardUid).toBeNull();
    expect(toggleGuard(startDraft('c1', 'sella.firebolt'), 'g1').guardUid).toBeNull();
  });

  it('lets Kindling mark up to 3 other cards for discard', () => {
    let d = startDraft('k', 'sella.kindling');
    d = toggleDiscard(d, 'k'); // the card being played can't be discarded
    expect(d.discardUids).toEqual([]);
    for (const uid of ['a', 'b', 'c', 'd']) d = toggleDiscard(d, uid);
    expect(d.discardUids).toEqual(['a', 'b', 'c']);
    d = toggleDiscard(d, 'b');
    expect(toChoices(d)).toEqual({ discardUids: ['a', 'c'] });
  });

  it('makes the Raise the Fallen pick optional', () => {
    let d = startDraft('c1', 'mortis.raise-the-fallen');
    expect(missingChoice(d)).toBeNull();
    d = toggleRecover(d, 'x');
    expect(toChoices(d)).toEqual({ recoverUid: 'x' });
    expect(d.needs.recoverExclude).toEqual(['mortis.raise-the-fallen']);
  });

  it('sends a target with Life Leech, Shield Slam and Disarm', () => {
    for (const cardId of ['mortis.life-leech', 'brakka.shield-slam', 'ryn.disarm']) {
      expect(missingChoice(startDraft('c', cardId))).toBe('Choose an opponent');
    }
  });
});
