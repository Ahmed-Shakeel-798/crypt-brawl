import { describe, expect, it } from 'vitest';
import { nextUint32, randomInt, seedRng, shuffle } from './rng.js';

describe('seeded RNG', () => {
  it('gives the same sequence for the same seed', () => {
    const a = seedRng('match-42');
    const b = seedRng('match-42');
    const seqA = Array.from({ length: 5 }, () => nextUint32(a));
    const seqB = Array.from({ length: 5 }, () => nextUint32(b));
    expect(seqA).toEqual(seqB);
  });

  it('gives different sequences for different seeds', () => {
    expect(nextUint32(seedRng('a'))).not.toBe(nextUint32(seedRng('b')));
  });

  it('keeps randomInt in range and roughly uniform', () => {
    const rng = seedRng('uniform');
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60_000; i++) counts[randomInt(rng, 6)]! += 1;
    for (const count of counts) expect(count).toBeGreaterThan(9_000);
    for (const count of counts) expect(count).toBeLessThan(11_000);
  });

  it('rejects an invalid range', () => {
    expect(() => randomInt(seedRng('x'), 0)).toThrow(RangeError);
  });

  it('shuffles into a permutation, deterministically', () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    const a = [...items];
    const b = [...items];
    shuffle(seedRng('deck'), a);
    shuffle(seedRng('deck'), b);
    expect(a).toEqual(b);
    expect(a).not.toEqual(items);
    expect([...a].sort((x, y) => x - y)).toEqual(items);
  });
});
