import { Dac, FRAMES_PER_SECOND } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

// The constants added to `dac.t` are the original instruction timings.

const signed = (v: number) => (v > 0 ? `+${v}` : String(v));

// ---- square: a square wave whose high and low halves change length separately

export interface SquareParams {
  /** Length of each half of the wave. All of these wrap at 256. */
  firstDelay: number;
  secondDelay: number;
  firstStep: number;
  secondStep: number;
  /** The sweep restarts when the second delay lands exactly here. */
  secondEnd: number;
  /** Added to the first delay before each new sweep. The sound ends when it reaches 0; 0 plays one sweep. */
  restartStep: number;
  /** Time spent on each setting. */
  hold: number;
  level: number;
}

export const SQUARE_SLIDERS: SliderDef<SquareParams>[] = [
  { key: 'firstDelay', label: 'First half', hint: 'Length of one half of the wave', min: 1, max: 255 },
  { key: 'firstStep', label: 'First half change', hint: 'Added at every step; wraps around at 256', min: -32, max: 32, format: signed },
  { key: 'secondDelay', label: 'Second half', hint: 'Length of the other half', min: 1, max: 255 },
  { key: 'secondStep', label: 'Second half change', hint: 'Added at every step; wraps around at 256', min: -32, max: 32, format: signed },
  { key: 'secondEnd', label: 'Sweep end', hint: 'The sweep ends when the second half lands exactly here', min: 0, max: 255 },
  { key: 'restartStep', label: 'Change per sweep', hint: 'Added to the first half before each new sweep; 0 plays one sweep', min: -32, max: 32, format: signed },
  { key: 'hold', label: 'Time per step', hint: 'How long each setting lasts', min: 32, max: 2048 },
  { key: 'level', label: 'Level', hint: 'How far the wave swings', min: 128, max: 255 },
];

/** Flip up and down, waiting `first` then `second`, until `hold` runs out. Returns false if it ran into `until`. */
export function swing(dac: Dac, first: number, second: number, hold: number, until: number): boolean {
  dac.t += 4;
  let left = hold;
  for (let half = 0; ; half ^= 1) {
    dac.t += half ? 6 : 9;
    dac.write(dac.level ^ 0xff);
    if (half) dac.t += 3;
    const wait = (half ? second : first) || 256;
    if (left <= wait) { dac.t += (left - 1) * 14 + 8; break; }
    dac.t += wait * 14;
    left -= wait;
    if (half) dac.t += 4;
    if (dac.t > until) return false;
  }
  const inverted = dac.level < 0x80;
  dac.t += inverted ? 17 : 15;
  dac.write(inverted ? dac.level ^ 0xff : dac.level);
  dac.t += 27;
  return dac.t <= until;
}

function square(dac: Dac, p: SquareParams, until: number): boolean {
  dac.t += 8;
  dac.write(p.level);
  let start = p.firstDelay;
  // Both loops stop after 256 rounds, because by then every wrapped value has repeated.
  for (let sweep = 0; sweep < 256; sweep++) {
    let first = start;
    let second = p.secondDelay;
    dac.t += 14;
    for (let step = 0; step < 256; step++) {
      if (!swing(dac, first, second, p.hold, until)) return false;
      first = (first + p.firstStep) & 0xff;
      second = (second + p.secondStep) & 0xff;
      if (second === p.secondEnd) break;
    }
    dac.t += 7;
    if (!p.restartStep) return true;
    start = (start + p.restartStep) & 0xff;
    dac.t += 11;
    if (!start) return true;
  }
  return true;
}

export function renderSquare(p: SquareParams, maxCycles: number): DacStream {
  const dac = new Dac();
  return dac.finish(!square(dac, p, maxCycles));
}

// ---- rising square: the same sound restarted every few frames, higher each time

export interface RisingSquareParams {
  triggers: number;
  frames: number;
  secondStep: number;
  secondEnd: number;
  hold: number;
}

export const RISING_SQUARE_SLIDERS: SliderDef<RisingSquareParams>[] = [
  { key: 'triggers', label: 'Restarts', hint: 'Each one is higher in pitch than the last', min: 1, max: 31 },
  { key: 'frames', label: 'Spacing', hint: 'Video frames between restarts', min: 1, max: 12 },
  { key: 'secondStep', label: 'Second half change', hint: 'Added at every step; wraps around at 256', min: -32, max: 32, format: signed },
  { key: 'secondEnd', label: 'Sweep end', hint: 'The sweep restarts when the second half lands exactly here', min: 0, max: 255 },
  { key: 'hold', label: 'Time per step', hint: 'How long each setting lasts', min: 32, max: 4096 },
];

export function renderRisingSquare(p: RisingSquareParams, maxCycles: number, clock: number): DacStream {
  const dac = new Dac();
  for (let i = 1; i <= p.triggers; i++) {
    const end = Math.min(maxCycles, (i * p.frames * clock) / FRAMES_PER_SECOND);
    // The delay falls in big steps at first, then smaller ones as the pitch climbs.
    const n = 32 - i;
    const firstDelay = n > 20 ? 100 + (n - 20) * 14 : n * 5;
    dac.until = end;
    while (dac.t < end) square(dac, { firstDelay, firstStep: 0, secondDelay: 1, secondStep: p.secondStep, secondEnd: p.secondEnd, restartStep: 0, hold: p.hold, level: 0xff }, end);
    if (dac.t > maxCycles) return dac.finish(true);
    dac.t = end;
  }
  return dac.finish(false);
}

// ---- riser: a waveform played faster and faster until its counter overflows

export interface RiserParams {
  wave: number[];
  speed: number;
  /** Added to the speed after every sixteen repeats of the wave. */
  rise: number;
}

export const RISER_SLIDERS: SliderDef<RiserParams>[] = [
  { key: 'speed', label: 'Starting speed', hint: 'Higher starts at a higher pitch', min: 1, max: 4000 },
  { key: 'rise', label: 'Rise', hint: 'Speed gained after every sixteen repeats of the wave', min: 1, max: 100, format: signed },
];

export function renderRiser(p: RiserParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0;
  let speed = p.speed;
  for (;;) {
    dac.t += 21;
    phase += speed;
    if (phase > 0xffff) {
      phase &= 0xffff;
      speed += p.rise;
      if (speed > 0xffff) return dac.finish(false);
    }
    dac.t += 8;
    dac.t += 5 + 2 + 2 + 4 + 4 + 5 + 5;
    dac.write(p.wave[(phase >> 8) & 15]);
    dac.t += 4;
    if (dac.t > maxCycles) return dac.finish(true);
  }
}

// ---- scream: falling square waves that start one after another, each half as loud

export interface ScreamParams {
  pitch: number;
  voices: number;
  /** A new voice joins when the last one has fallen to this pitch. */
  joinAt: number;
  joinPitch: number;
  /** Samples between each drop in pitch. */
  hold: number;
}

export const SCREAM_SLIDERS: SliderDef<ScreamParams>[] = [
  { key: 'pitch', label: 'Starting pitch', hint: 'Higher is higher', min: 2, max: 127 },
  { key: 'voices', label: 'Voices', hint: 'Echoes, each half as loud as the last', min: 1, max: 4 },
  { key: 'joinAt', label: 'Echo delay', hint: 'The next voice starts when the last falls to this pitch', min: 1, max: 126 },
  { key: 'joinPitch', label: 'Echo pitch', hint: 'Starting pitch of each new voice', min: 2, max: 127 },
  { key: 'hold', label: 'Fall time', hint: 'Samples between each drop in pitch', min: 16, max: 1024 },
];

export function renderScream(p: ScreamParams, maxCycles: number): DacStream {
  const dac = new Dac();
  const pitch = [p.pitch, 0, 0, 0];
  const phase = [0, 0, 0, 0];
  for (;;) {
    for (let i = 0; i < p.hold; i++) {
      dac.t += 11;
      let sum = 0;
      for (let v = 0; v < 4; v++) {
        phase[v] = (phase[v] + pitch[v]) & 0xff;
        dac.t += 41;
        if (phase[v] & 0x80) { sum += 0x80 >> v; dac.t += 3; }
      }
      dac.t += 5;
      dac.write(sum);
      dac.t += 10;
      if (dac.t > maxCycles) return dac.finish(true);
    }
    dac.t += 5;
    let active = false;
    for (let v = 0; v < 4; v++) {
      dac.t += 9 + 15;
      if (!pitch[v]) continue;
      dac.t += 6 + 9;
      if (pitch[v] === p.joinAt && v + 1 < p.voices) pitch[v + 1] = p.joinPitch;
      if (pitch[v] === p.joinAt) dac.t += 8;
      pitch[v]--;
      active = true;
    }
    dac.t += 6;
    if (!active) return dac.finish(false);
  }
}
