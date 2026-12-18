/**
 * Sound effects, synthesised with the Web Audio API: no audio files to download
 * and nothing licensed. Every sound is a few oscillators or a burst of filtered
 * noise with a short envelope. Without Web Audio (old browsers, tests) every
 * call is a no-op.
 */

export const SOUND_NAMES = [
  'start',
  'play',
  'hit',
  'hurt',
  'clang',
  'shatter',
  'guardUp',
  'heal',
  'surge',
  'draw',
  'shuffle',
  'yourTurn',
  'knockout',
  'victory',
  'defeat',
] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

/** Overall loudness, before the limiter. Kept moderate: these play often. */
const MASTER_GAIN = 1.2;

interface ToneOptions {
  type?: OscillatorType;
  gain?: number;
  /** Glide to this frequency by the end of the tone. */
  to?: number;
  attack?: number;
  /** Low-pass cut-off, to soften bright waveforms. */
  lowpass?: number;
}

interface NoiseOptions {
  gain?: number;
  filter?: BiquadFilterType;
  freq?: number;
  /** Sweep the filter to this frequency by the end. */
  to?: number;
  q?: number;
  attack?: number;
}

/** Draws sounds into any audio context: the live one, or an offline one for checks. */
export class Synth {
  private noiseBuffer: AudioBuffer | null = null;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
  ) {}

  play(sound: SoundName, at: number): void {
    RECIPES[sound](this, at);
  }

  tone(freq: number, start: number, duration: number, options: ToneOptions = {}): void {
    const { type = 'sine', gain = 0.3, to, attack = 0.005, lowpass } = options;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    let node: AudioNode = osc;
    if (lowpass) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      node.connect(filter);
      node = filter;
    }
    node.connect(this.envelope(start, duration, gain, attack));
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  noise(start: number, duration: number, options: NoiseOptions = {}): void {
    const { gain = 0.3, filter = 'bandpass', freq = 1_000, to, q = 1, attack = 0.002 } = options;
    const source = this.ctx.createBufferSource();
    source.buffer = this.whiteNoise();
    const biquad = this.ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.Q.value = q;
    biquad.frequency.setValueAtTime(freq, start);
    if (to) biquad.frequency.exponentialRampToValueAtTime(to, start + duration);
    source.connect(biquad).connect(this.envelope(start, duration, gain, attack));
    source.start(start, Math.random() * 0.5);
    source.stop(start + duration + 0.05);
  }

  /** A gain node that rises quickly to `peak` and decays to silence. */
  private envelope(start: number, duration: number, peak: number, attack: number): GainNode {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    gain.connect(this.out);
    return gain;
  }

  private whiteNoise(): AudioBuffer {
    if (!this.noiseBuffer) {
      const length = this.ctx.sampleRate; // one second
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  }
}

/** Musical note frequencies used below. */
const NOTE = {
  C4: 261.63,
  Eb4: 311.13,
  G4: 392.0,
  C5: 523.25,
  E5: 659.25,
  G5: 783.99,
  B5: 987.77,
  C6: 1046.5,
  E6: 1318.5,
  G6: 1567.98,
};

const RECIPES: Record<SoundName, (s: Synth, t: number) => void> = {
  /** A drum hit and an open chord: the match begins. */
  start(s, t) {
    s.tone(90, t, 0.35, { to: 45, gain: 0.5 });
    s.noise(t, 0.12, { filter: 'lowpass', freq: 900, gain: 0.25 });
    for (const f of [NOTE.C4, NOTE.G4, NOTE.C5]) {
      s.tone(f, t + 0.1, 0.9, { type: 'triangle', gain: 0.1, attack: 0.03 });
    }
  },
  /** A card snapped down: a short swish and a tap. */
  play(s, t) {
    s.noise(t, 0.11, { freq: 2_800, to: 700, q: 1.2, gain: 0.5 });
    s.tone(180, t + 0.07, 0.06, { type: 'triangle', to: 120, gain: 0.4 });
  },
  /** Someone else is hit: a solid thud. */
  hit(s, t) {
    s.tone(150, t, 0.2, { to: 60, gain: 0.55 });
    s.noise(t, 0.08, { filter: 'lowpass', freq: 1_200, gain: 0.3 });
  },
  /** You are hit: deeper, longer and louder than `hit`. */
  hurt(s, t) {
    s.tone(120, t, 0.32, { to: 40, gain: 0.75 });
    s.tone(240, t, 0.12, { type: 'square', to: 90, gain: 0.12, lowpass: 900 });
    s.noise(t, 0.14, { filter: 'lowpass', freq: 800, gain: 0.4 });
  },
  /** A guard soaks up damage: a metallic clang (inharmonic partials). */
  clang(s, t) {
    for (const [f, g] of [
      [523, 0.32],
      [1_312, 0.2],
      [1_873, 0.14],
      [2_741, 0.1],
    ] as const) {
      s.tone(f, t, 0.45, { type: 'triangle', gain: g });
    }
    s.noise(t, 0.04, { filter: 'highpass', freq: 3_000, gain: 0.3 });
  },
  /** A guard breaks: a crash of bright noise and falling shards. */
  shatter(s, t) {
    s.noise(t, 0.35, { filter: 'highpass', freq: 2_500, to: 6_000, gain: 0.35 });
    s.tone(110, t, 0.18, { to: 55, gain: 0.35 });
    [2_637, 3_520, 2_960, 3_951].forEach((f, i) => {
      s.tone(f, t + 0.04 + i * 0.045, 0.12, { type: 'triangle', gain: 0.06 });
    });
  },
  /** A guard goes up: a wooden thunk with a small rising ring. */
  guardUp(s, t) {
    s.tone(200, t, 0.16, { type: 'triangle', to: 300, gain: 0.6 });
    s.noise(t, 0.05, { filter: 'lowpass', freq: 1_500, gain: 0.3 });
    s.tone(600, t + 0.05, 0.25, { type: 'triangle', gain: 0.12 });
  },
  /** Healing: a soft rising arpeggio. */
  heal(s, t) {
    [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) => {
      s.tone(f, t + i * 0.07, 0.4, { gain: 0.14, attack: 0.02 });
    });
  },
  /** An extra play: a quick upward sparkle. */
  surge(s, t) {
    [NOTE.C6, NOTE.E6, NOTE.G6].forEach((f, i) => {
      s.tone(f, t + i * 0.04, 0.16, { type: 'triangle', gain: 0.2 });
    });
    s.tone(700, t, 0.12, { to: 1_600, gain: 0.12 });
  },
  /** A card drawn or discarded: a light flick. */
  draw(s, t) {
    s.noise(t, 0.06, { freq: 4_000, to: 2_000, q: 1.2, gain: 0.65 });
  },
  /** A deck reshuffled: a riffle of flicks. */
  shuffle(s, t) {
    for (let i = 0; i < 6; i++) {
      s.noise(t + i * 0.035, 0.04, { freq: 3_000 + i * 200, q: 1.2, gain: 0.4 });
    }
  },
  /** Your turn: two clear bell notes, easy to hear from another tab. */
  yourTurn(s, t) {
    for (const [start, f] of [
      [0, NOTE.E5],
      [0.16, NOTE.B5],
    ] as const) {
      s.tone(f, t + start, 0.9, { gain: 0.2, attack: 0.004 });
      s.tone(f * 2.76, t + start, 0.4, { gain: 0.04 }); // bell overtone
    }
  },
  /** A hero is knocked out: a heavy fall. */
  knockout(s, t) {
    s.tone(220, t, 0.6, { type: 'sawtooth', to: 50, gain: 0.25, lowpass: 700 });
    s.tone(80, t + 0.05, 0.45, { to: 35, gain: 0.6 });
    s.noise(t + 0.05, 0.3, { filter: 'lowpass', freq: 600, gain: 0.3 });
  },
  /** You won: a short rising fanfare. */
  victory(s, t) {
    [NOTE.C5, NOTE.E5, NOTE.G5].forEach((f, i) => {
      s.tone(f, t + i * 0.12, 0.2, { type: 'square', gain: 0.07, lowpass: 2_500 });
      s.tone(f, t + i * 0.12, 0.2, { type: 'triangle', gain: 0.12 });
    });
    for (const f of [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6]) {
      s.tone(f, t + 0.36, 1.1, { type: 'triangle', gain: 0.1, attack: 0.02 });
    }
  },
  /** You lost: a slow falling minor line. */
  defeat(s, t) {
    [NOTE.G4, NOTE.Eb4, NOTE.C4].forEach((f, i) => {
      s.tone(f, t + i * 0.28, i === 2 ? 1.1 : 0.4, { type: 'triangle', gain: 0.28, attack: 0.02 });
    });
  },
};

/** The game's output chain: overall volume, then a limiter so stacked sounds can't clip. */
export function createOutput(ctx: BaseAudioContext): AudioNode {
  const master = ctx.createGain();
  master.gain.value = MASTER_GAIN;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 12;
  master.connect(limiter).connect(ctx.destination);
  return master;
}

// ---- The live player ----

const MUTED_KEY = 'crypt-brawl.muted';

let ctx: AudioContext | null = null;
let synth: Synth | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

function context(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = typeof window === 'undefined' ? undefined : window.AudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  synth = new Synth(ctx, createOutput(ctx));
  return ctx;
}

/**
 * Browsers keep audio off until the page gets a click or key press. Call this
 * from such an event so sounds work from then on.
 */
export function unlockAudio(): void {
  if (muted) return;
  const audio = context();
  if (audio?.state === 'suspended') void audio.resume();
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    window.localStorage.setItem(MUTED_KEY, value ? '1' : '0');
  } catch {
    // Storage unavailable: the choice lasts until the page closes.
  }
  if (!value) unlockAudio();
}

/** Plays a sound now, or `delayMs` from now. */
export function playSound(sound: SoundName, delayMs = 0): void {
  if (muted) return;
  const audio = context();
  if (!audio || !synth) return;
  if (audio.state === 'suspended') void audio.resume();
  synth.play(sound, audio.currentTime + 0.01 + delayMs / 1_000);
}
