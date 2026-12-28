import { Dac } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

// Pac-Man's sounds. The game has no sound program that works out a wave point by point. A chip reads short waves
// out of a memory by itself, and 60 times a second the main program tells it how fast to read and how loud to play.

/** The chip moves along its wave this many times a second. */
export const CHIP_CLOCK = 96000;
/** How many of those there are in one frame of the picture: exactly 60.6 frames a second. */
export const FRAME = 1584;
/** The place on the wave is a 20-bit number, and its top five bits choose one of the 32 steps. */
const TURN = 1 << 20;
export const hzOf = (move: number, clock = CHIP_CLOCK) => (move * clock) / TURN;

/** The waves these sounds use. Each has 32 steps, and each step is a level from 0 to 15. The names are ours. */
export const CHIP_WAVES = {
  smooth: [7, 9, 10, 11, 12, 13, 13, 14, 14, 14, 13, 13, 12, 11, 10, 9, 7, 5, 4, 3, 2, 1, 1, 0, 0, 0, 1, 1, 2, 3, 4, 5],
  bumpy: [7, 12, 14, 14, 13, 11, 9, 10, 11, 11, 10, 9, 6, 4, 3, 5, 7, 9, 11, 10, 8, 5, 4, 3, 3, 4, 5, 3, 1, 0, 0, 2],
  hills: [7, 10, 12, 13, 14, 13, 12, 10, 7, 4, 2, 1, 0, 1, 2, 4, 7, 11, 13, 14, 13, 11, 7, 3, 1, 0, 1, 3, 7, 14, 7, 0],
  jagged: [7, 13, 11, 8, 11, 13, 9, 6, 11, 14, 12, 7, 9, 10, 6, 2, 7, 12, 8, 4, 5, 7, 2, 0, 3, 8, 5, 1, 3, 6, 3, 1],
  shiver: [0, 8, 15, 7, 1, 8, 14, 7, 2, 8, 13, 7, 3, 8, 12, 7, 4, 8, 11, 7, 5, 8, 10, 7, 6, 8, 9, 7, 7, 8, 8, 7],
  buzz: [7, 8, 6, 9, 5, 10, 4, 11, 3, 12, 2, 13, 1, 14, 0, 15, 0, 15, 1, 14, 2, 13, 3, 12, 4, 11, 5, 10, 6, 9, 7, 8],
  triangle: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
};

/** Read a wave over and over, staying on each of its numbers for `stay` ticks. */
export function readWave(wave: number[], stay: number, long: number): DacStream {
  const dac = new Dac();
  for (let i = 0; i * stay < long; i++) { dac.write(wave[i % wave.length] * 17); dac.t += stay; }
  return dac.finish(false);
}

/** Reads a wave at the chip's own speed. */
export class Chip {
  readonly dac = new Dac();
  private place = 0;
  readonly most: number;
  constructor(most: number) { this.most = most; }
  /** Play one frame. Returns false once time is up. */
  frame(wave: number[], move: number, loud: number): boolean {
    const { dac } = this;
    for (let i = 0; i < FRAME; i++) {
      this.place = (this.place + move) & (TURN - 1);
      dac.write(128 + (wave[this.place >> 15] - 8) * loud);
      dac.t++;
      if (dac.t > this.most) return false;
    }
    return true;
  }
  /** Rest for a few frames. */
  rest(frames: number): boolean {
    this.dac.write(128);
    this.dac.t += frames * FRAME;
    return this.dac.t <= this.most;
  }
  end(): DacStream { this.dac.write(128); return this.dac.finish(false); }
}

// ---- effect: the player that nearly every sound goes through

export interface EffectParams {
  wave: number[]; pitch: number; octave: number; step: number;
  /** Frames in one slide, and how many slides there are. */
  frames: number; slides: number;
  /** 1 to turn around after every slide, 0 to jump back to the start. */
  turn: number;
  /** Added to the starting pitch each time it comes back to it. */
  climb: number;
  loud: number;
  /** 1 to fade by one with every frame. */
  fade: number;
  /** Added to the loudness each time it comes back to the start. */
  louder: number;
}
export const EFFECT_SLIDERS: SliderDef<EffectParams>[] = [
  { key: 'pitch', label: 'Pitch', hint: 'Where the first slide starts', min: 0, max: 255 },
  { key: 'octave', label: 'Octave', hint: 'One more doubles every pitch', min: 4, max: 11 },
  { key: 'step', label: 'Step', hint: 'Added to the pitch 60 times a second. Below zero slides down', min: -20, max: 20 },
  { key: 'frames', label: 'Slide length', hint: 'In frames of the picture, about 60 to a second', min: 2, max: 60 },
  { key: 'slides', label: 'Slides', hint: 'How many before it stops', min: 1, max: 40 },
  { key: 'turn', label: 'Turn around', hint: 'Slide back again, and don’t jump back to the start', min: 0, max: 1, toggle: true },
  { key: 'climb', label: 'Climb', hint: 'Moves the start of each new slide up or down', min: -10, max: 10 },
  { key: 'loud', label: 'Loudness', hint: 'From 0 to 15', min: 1, max: 15 },
  { key: 'fade', label: 'Fade', hint: 'Get quieter with every frame, and loud again with every slide', min: 0, max: 1, toggle: true },
  { key: 'louder', label: 'Louder or softer', hint: 'Changes the loudness each time it goes back to the start', min: -3, max: 3 },
];

/** The pitch and loudness for every frame. */
export function* effectFrames(p: EffectParams): Generator<[pitch: number, loud: number]> {
  let start = p.pitch, pitch = start, left = p.frames, slides = p.slides, down = false, loud = p.loud, now = loud;
  for (;;) {
    left--;
    if (left === 0) {
      slides--;
      if (slides === 0) return;
      left = p.frames;
      if (p.turn) down = !down;
      if (!down) {
        start = (start + p.climb) & 255;
        pitch = start;
        loud = Math.max(0, Math.min(15, loud + p.louder));
      }
      now = loud;
    }
    pitch = (pitch + (down ? -p.step : p.step)) & 255;
    if (p.fade) now = Math.max(0, now - 1);
    yield [pitch, now];
  }
}
export function renderEffect(p: EffectParams, maxCycles: number): DacStream {
  const chip = new Chip(maxCycles);
  for (const [pitch, loud] of effectFrames(p)) if (!chip.frame(p.wave, pitch << p.octave, loud)) return chip.dac.finish(true);
  return chip.end();
}

// ---- munch: a slide up and a slide down, taking turns

export interface MunchParams { wave: number[]; low: number; high: number; octave: number; step: number; frames: number; gap: number; bites: number; loud: number }
export const MUNCH_SLIDERS: SliderDef<MunchParams>[] = [
  { key: 'low', label: 'Low pitch', hint: 'Where the slide up starts', min: 0, max: 120 },
  { key: 'high', label: 'High pitch', hint: 'Where the slide down starts', min: 0, max: 255 },
  { key: 'octave', label: 'Octave', hint: 'One more doubles every pitch', min: 4, max: 10 },
  { key: 'step', label: 'Step', hint: 'How far each slide moves, 60 times a second', min: 1, max: 20 },
  { key: 'frames', label: 'Bite length', hint: 'In frames of the picture', min: 1, max: 20 },
  { key: 'gap', label: 'Rest', hint: 'Frames of quiet after each bite', min: 0, max: 30 },
  { key: 'bites', label: 'Bites', hint: 'How many dots to eat', min: 1, max: 24 },
  { key: 'loud', label: 'Loudness', hint: 'From 0 to 15', min: 1, max: 15 },
];
export function renderMunch(p: MunchParams, maxCycles: number): DacStream {
  const chip = new Chip(maxCycles);
  for (let bite = 0; bite < p.bites; bite++) {
    let pitch = bite % 2 ? p.high : p.low;
    for (let i = 0; i < p.frames; i++) {
      pitch = (pitch + (bite % 2 ? -p.step : p.step)) & 255;
      if (!chip.frame(p.wave, pitch << p.octave, p.loud)) return chip.dac.finish(true);
    }
    if (bite < p.bites - 1 && p.gap && !chip.rest(p.gap)) return chip.dac.finish(true);
  }
  return chip.end();
}

// ---- wilt: a long wobbling fall, cut off by a few quick pops

export interface WiltParams { wave: number[]; pitch: number; sink: number; frames: number; softer: number; length: number; pops: number; leap: number }
export const WILT_SLIDERS: SliderDef<WiltParams>[] = [
  { key: 'pitch', label: 'Pitch', hint: 'Where the fall starts', min: 10, max: 120 },
  { key: 'frames', label: 'Wobble length', hint: 'Frames down, and as many up again', min: 2, max: 20 },
  { key: 'sink', label: 'Sink', hint: 'How much lower each wobble starts', min: 0, max: 8 },
  { key: 'softer', label: 'Softer', hint: 'How much quieter each wobble is', min: 0, max: 3 },
  { key: 'length', label: 'Fall length', hint: 'Frames before the pops cut it off', min: 4, max: 160 },
  { key: 'pops', label: 'Pops', hint: 'How many at the end', min: 0, max: 8 },
  { key: 'leap', label: 'Pop step', hint: 'How fast each pop rises', min: 1, max: 6 },
];
export const wiltFall = (p: WiltParams): EffectParams => ({ wave: p.wave, pitch: p.pitch, octave: 8, step: -1, frames: p.frames, slides: 1000, turn: 1, climb: -p.sink, loud: 15, fade: 0, louder: -p.softer });
export const wiltPop = (p: WiltParams): EffectParams => ({ wave: CHIP_WAVES.smooth, pitch: 0, octave: 11, step: p.leap, frames: 12, slides: 1, turn: 0, climb: 0, loud: 8, fade: 0, louder: 0 });
export function renderWilt(p: WiltParams, maxCycles: number): DacStream {
  const chip = new Chip(maxCycles);
  let left = p.length;
  for (const [pitch, loud] of effectFrames(wiltFall(p))) {
    if (left-- === 0) break;
    if (!chip.frame(p.wave, pitch << 8, loud)) return chip.dac.finish(true);
  }
  for (let pop = 0; pop < p.pops; pop++) {
    if (pop && !chip.rest(1)) return chip.dac.finish(true);
    for (const [pitch, loud] of effectFrames(wiltPop(p))) if (!chip.frame(CHIP_WAVES.smooth, pitch << 11, loud)) return chip.dac.finish(true);
  }
  return chip.end();
}
