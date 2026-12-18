import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Just enough of the Web Audio API to count the nodes a sound builds. */
class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}
class FakeNode {
  connect(next: FakeNode) {
    return next;
  }
}
class FakeSource extends FakeNode {
  frequency = new FakeParam();
  type = '';
  buffer: unknown = null;
  start = vi.fn();
  stop = vi.fn();
}
const started: FakeSource[] = [];
class FakeAudioContext {
  static created = 0;
  state = 'suspended';
  currentTime = 1;
  sampleRate = 8_000;
  destination = new FakeNode();
  constructor() {
    FakeAudioContext.created++;
  }
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  createOscillator() {
    const osc = new FakeSource();
    started.push(osc);
    return osc;
  }
  createBufferSource() {
    const source = new FakeSource();
    started.push(source);
    return source;
  }
  createGain() {
    return Object.assign(new FakeNode(), { gain: new FakeParam() });
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), {
      type: '',
      frequency: new FakeParam(),
      Q: new FakeParam(),
    });
  }
  createDynamicsCompressor() {
    return Object.assign(new FakeNode(), { threshold: new FakeParam(), ratio: new FakeParam() });
  }
  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
}

/** A fresh copy of the module, so its audio context and mute flag start over. */
async function loadSfx() {
  vi.resetModules();
  return import('./sfx.js');
}

beforeEach(() => {
  localStorage.clear();
  started.length = 0;
  FakeAudioContext.created = 0;
});
afterEach(() => vi.unstubAllGlobals());

describe('sound effects', () => {
  it('does nothing where the browser has no Web Audio', async () => {
    const sfx = await loadSfx();
    expect(() => {
      sfx.unlockAudio();
      sfx.playSound('hit');
    }).not.toThrow();
  });

  it('builds and schedules every sound', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const sfx = await loadSfx();
    for (const name of sfx.SOUND_NAMES) {
      started.length = 0;
      sfx.playSound(name, 200);
      expect(started.length, name).toBeGreaterThan(0);
      // Scheduled on the audio clock: now (1 s) + 10 ms + the 200 ms delay.
      expect(
        Math.min(...started.map((s) => s.start.mock.calls[0]![0] as number)),
        name,
      ).toBeCloseTo(1.21);
    }
    expect(FakeAudioContext.created).toBe(1);
  });

  it('wakes the audio context on the first click', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const sfx = await loadSfx();
    sfx.unlockAudio();
    expect(FakeAudioContext.created).toBe(1);
  });

  it('stays silent when muted, and remembers the choice', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    let sfx = await loadSfx();
    expect(sfx.isMuted()).toBe(false);
    sfx.setMuted(true);
    sfx.playSound('yourTurn');
    expect(started).toHaveLength(0);
    expect(localStorage.getItem('crypt-brawl.muted')).toBe('1');

    sfx = await loadSfx();
    expect(sfx.isMuted()).toBe(true);
    sfx.setMuted(false);
    sfx.playSound('yourTurn');
    expect(started.length).toBeGreaterThan(0);
  });
});
