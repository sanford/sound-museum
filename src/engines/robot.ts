import { Dac, ShiftRegister } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

// The sounds Williams added for Robotron. The constants added to `dac.t` are the original instruction timings.

const signed = (v: number) => (v > 0 ? `+${v}` : String(v));
const byte = (v: number) => v & 0xff;

// ---- siren: a square wave that slides from one pitch to another, with optional echoes

export interface SirenParams {
  from: number;
  to: number;
  step: number;
  /** Cycles of the wave at each pitch. */
  cycles: number;
  repeats: number;
  /** 1 to slide back again after each sweep. */
  back: number;
  level: number;
  /** Taken off the level after each repeat. */
  fade: number;
}

export const SIREN_SLIDERS: SliderDef<SirenParams>[] = [
  { key: 'from', label: 'Starting delay', hint: 'Longer delays sound lower', min: 1, max: 255 },
  { key: 'to', label: 'Ending delay', hint: 'Where the slide stops', min: 1, max: 255 },
  { key: 'step', label: 'Step', hint: 'Bigger steps make a faster, rougher slide', min: 1, max: 32 },
  { key: 'cycles', label: 'Cycles per step', hint: 'How long each pitch lasts', min: 1, max: 32 },
  { key: 'repeats', label: 'Repeats', hint: 'Times the slide plays', min: 1, max: 255 },
  { key: 'back', label: 'Slide back', hint: 'Return to the first pitch before repeating', min: 0, max: 1, toggle: true },
  { key: 'level', label: 'Level', hint: '128 is silent', min: 128, max: 255 },
  { key: 'fade', label: 'Echo fade', hint: 'Volume lost with each repeat', min: 0, max: 64 },
];

/** Half a wave lasts 30 cycles plus 6 for each count of the delay. */
const halfWave = (delay: number) => 30 + 6 * delay;
/**
 * The first half after a change of pitch. The original takes 5 counts off to make up for the time it
 * spent, and with a delay of 5 or less that wraps around to a much longer wait.
 */
const firstHalfWave = (delay: number) => (delay > 5 ? halfWave(delay) : 60 + 6 * (delay + 251));

function slide(dac: Dac, from: number, to: number, step: number, cycles: number, level: number, until: number): boolean {
  const down = to < from;
  let delay = from;
  let out = byte(~level);
  for (let first = true; ; first = false) {
    for (let half = 0; half < cycles * 2; half++) {
      dac.write(out);
      out ^= 0xff;
      dac.t += half || first ? halfWave(delay) : firstHalfWave(delay);
      if (dac.t > until) return false;
    }
    delay += down ? -step : step;
    if (down ? delay <= to : delay >= to) break;
  }
  dac.write(out);
  return true;
}

export function renderSiren(p: SirenParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let level = p.level;
  for (let i = 0; i < p.repeats && level >= 0x80; i++) {
    if (i) dac.t += p.back ? 159 : 180;
    if (!slide(dac, p.from, p.to, p.step, p.cycles, level, maxCycles)) return dac.finish(true);
    if (p.back) {
      dac.t += 153;
      if (!slide(dac, p.to, p.from, p.step, p.cycles, level, maxCycles)) return dac.finish(true);
    }
    level -= p.fade;
  }
  return dac.finish(false);
}

// ---- bleeps: a string of short tones at random pitches

export interface BleepsParams { count: number; cycles: number; lowest: number; range: number; seed: number }

export const BLEEPS_SLIDERS: SliderDef<BleepsParams>[] = [
  { key: 'count', label: 'Bleeps', hint: 'How many tones to play', min: 1, max: 128 },
  { key: 'cycles', label: 'Cycles per bleep', hint: 'Higher notes finish sooner', min: 4, max: 255 },
  { key: 'lowest', label: 'Shortest delay', hint: 'Lower lets the pitch go higher', min: 1, max: 128 },
  { key: 'range', label: 'Pitch range', hint: 'How much the delay can vary', min: 1, max: 127 },
  { key: 'seed', label: 'Random seed', hint: 'A different tune each time', min: 0, max: 255 },
];

export function renderBleeps(p: BleepsParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let random = p.seed;
  for (let i = 0; i < p.count; i++) {
    random = byte(random * 3 + 11);
    const delay = p.lowest + Math.floor((random * p.range) / 256);
    if (i) dac.t += 92;
    for (let half = 0; half < p.cycles * 2; half++) {
      dac.write(half % 2 ? 0xaf : 0x50);
      dac.t += halfWave(delay);
    }
    dac.write(0x50);
    if (dac.t > maxCycles) return dac.finish(true);
  }
  return dac.finish(false);
}

// ---- drop: a square wave that steps down in pitch, giving each pitch the same time

export interface DropParams { from: number; step: number; hold: number }

export const DROP_SLIDERS: SliderDef<DropParams>[] = [
  { key: 'from', label: 'Starting delay', hint: 'Longer delays sound lower', min: 1, max: 255 },
  { key: 'step', label: 'Delay change', hint: 'Added after each step', min: 1, max: 32, format: signed },
  { key: 'hold', label: 'Time per step', hint: 'How long each pitch lasts', min: 32, max: 4096 },
];

export function renderDrop(p: DropParams, maxCycles: number): DacStream {
  const dac = new Dac();
  for (let delay = p.from; delay < 256; delay += p.step) {
    let left = p.hold - 1;
    for (let half = 0; ; half ^= 1) {
      dac.write(half ? 0x60 : 0x9f);
      if (left <= delay) { dac.t += 18 * (left - 1) + 13; break; }
      dac.t += half ? 5 : 6;
      dac.t += 18 * delay + (half ? 4 : 0);
      left -= delay + 1;
      if (left === 0) { dac.t += half ? 8 : 7; break; }
      dac.t += half ? 13 : 12;
    }
    dac.t += 25;
    if (dac.t > maxCycles) return dac.finish(true);
  }
  return dac.finish(false);
}

// ---- buzz: pulses that drift further and further apart

export interface BuzzParams { gap: number; growth: number; width: number; hold: number }

export const BUZZ_SLIDERS: SliderDef<BuzzParams>[] = [
  { key: 'gap', label: 'First gap', hint: 'Time between the first two pulses', min: 1, max: 2000 },
  { key: 'growth', label: 'Gap growth', hint: 'Added to the gap after each pulse', min: 0, max: 64, format: signed },
  { key: 'width', label: 'Pulse width', hint: 'How long each pulse lasts', min: 1, max: 4000 },
  { key: 'hold', label: 'Length', hint: 'The original runs until interrupted', min: 1, max: 100, format: (v) => `${(v / 10).toFixed(1)} s` },
];

export function renderBuzz(p: BuzzParams, maxCycles: number, clock: number): DacStream {
  const dac = new Dac();
  const wanted = (p.hold / 10) * clock;
  for (let gap = p.gap; dac.t <= Math.min(wanted, maxCycles); gap += p.growth) {
    dac.write(0);
    dac.t += 19 + 8 * gap;
    dac.write(0xff);
    dac.t += 14 + 8 * p.width;
  }
  return dac.finish(wanted > maxCycles);
}

// ---- clicks: a few square pulses at each of a list of delays

export interface ClicksParams { pattern: number[]; counts: number[]; level: number }

export const CLICKS_SLIDERS: SliderDef<ClicksParams>[] = [
  { key: 'level', label: 'Level', hint: 'Height of the pulses', min: 1, max: 255 },
];

export function renderClicks(p: ClicksParams, maxCycles: number): DacStream {
  const dac = new Dac();
  for (const [i, delay] of p.pattern.entries()) {
    const wait = 49 * (delay || 256);
    const count = p.counts[i] ?? 1;
    for (let n = 0; n < count; n++) {
      dac.write(p.level);
      dac.t += 9 + wait;
      dac.write(0);
      dac.t += wait + (n < count - 1 ? 17 : 69);
      if (dac.t > maxCycles) return dac.finish(true);
    }
  }
  return dac.finish(false);
}

// ---- stairs: a stepped wave whose pitch swoops, driven by speed and acceleration

export interface StairsParams { delay: number; speed: number; rise: number; turn: number; fall: number; end: number }

export const STAIRS_SLIDERS: SliderDef<StairsParams>[] = [
  { key: 'delay', label: 'Starting delay', hint: 'Longer delays sound lower', min: 16, max: 255 },
  { key: 'speed', label: 'Starting speed', hint: 'Change in delay per wave, in 1/256ths; negative climbs', min: -1024, max: -64, format: signed },
  { key: 'rise', label: 'First slow-down', hint: 'Added to the speed every sixteen waves', min: 1, max: 128, format: signed },
  { key: 'turn', label: 'Turning speed', hint: 'The second slow-down takes over here', min: -63, max: -1, format: signed },
  { key: 'fall', label: 'Second slow-down', hint: 'Added to the speed every sixteen waves after that', min: 1, max: 32, format: signed },
  { key: 'end', label: 'Final speed', hint: 'The sound ends when the pitch is falling this fast', min: 0, max: 256, format: signed },
];

export function renderStairs(p: StairsParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let place = p.delay * 256;
  let speed = p.speed;
  for (const [change, target] of [[p.rise, p.turn], [p.fall, p.end]]) {
    if (dac.t) dac.t += 19;
    do {
      for (let i = 0; i < 16; i++) {
        const wait = 20 * ((place >> 8) || 256);
        for (let k = 0; k < 16; k++) {
          dac.write(k < 8 ? k * 32 : (15 - k) * 32);
          dac.t += k === 7 ? 29 + wait : 11;
          if (dac.t > maxCycles) return dac.finish(true);
        }
        dac.t += 46 + wait;
        place = (place + speed) & 0xffff;
        if (dac.t > maxCycles) return dac.finish(true);
      }
      dac.t += 29 + (byte(speed) + change > 0xff ? 6 : 0);
      speed += change;
    } while (speed < target);
  }
  return dac.finish(false);
}

// ---- hum: a short wave played slower and slower

export interface HumParams { wave: number[]; from: number; to: number; count: number; delay: number }

export const HUM_SLIDERS: SliderDef<HumParams>[] = [
  { key: 'from', label: 'Starting speed', hint: 'Higher is higher in pitch', min: 1, max: 128 },
  { key: 'to', label: 'Ending speed', hint: 'The slide stops here', min: 0, max: 127 },
  { key: 'count', label: 'Samples per step', hint: 'How long each speed lasts', min: 1, max: 1024 },
  { key: 'delay', label: 'Delay', hint: 'Time between samples; longer is lower and rougher', min: 1, max: 100 },
];

export function renderHum(p: HumParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0;
  for (let speed = p.from; speed > p.to; speed--) {
    for (let i = 0; i < p.count; i++) {
      phase = byte(phase + speed);
      dac.write(p.wave[Math.floor((phase * p.wave.length) / 256)]);
      dac.t += 48 + 6 * p.delay;
      if (dac.t > maxCycles) return dac.finish(true);
    }
    dac.t += 21;
  }
  return dac.finish(false);
}

// ---- trio: three square waves and a noise, each with its own pitch and slide

/** Settings for the three waves are lists of three. Each `first` value is the counter's setting as the sound starts. */
export interface TrioParams {
  delay1: number; delay2: number; delay3: number;
  level1: number; level2: number; level3: number;
  slide1: number; slide2: number; slide3: number;
  every1: number; every2: number; every3: number;
  end1: number; end2: number; end3: number;
  noiseDelay: number;
  noiseLevel: number;
  /** 1 to wait a random time before each step. */
  jitter: number;
  /** Noise samples before the volume halves. */
  fadeEvery: number;
  firstDelay: number[];
  firstSlide: number[];
  seed: number;
}

export const TRIO_SLIDERS: SliderDef<TrioParams>[] = [
  ...([1, 2, 3] as const).flatMap((n): SliderDef<TrioParams>[] => [
    { key: `delay${n}`, label: `Wave ${n} delay`, hint: 'Longer delays sound lower; 0 counts as 256', min: 0, max: 255 },
    { key: `level${n}`, label: `Wave ${n} level`, hint: 'Added and taken away in turn; wraps at 256', min: 0, max: 255 },
    { key: `slide${n}`, label: `Wave ${n} slide`, hint: 'Added to the delay at each step', min: -128, max: 127, format: signed },
    { key: `every${n}`, label: `Wave ${n} slide time`, hint: 'Flips before the delay changes', min: 0, max: 255 },
  ]),
  { key: 'noiseDelay', label: 'Noise delay', hint: '0 turns the noise off', min: 0, max: 127 },
  { key: 'noiseLevel', label: 'Noise level', hint: 'Height of the noise', min: 0, max: 127 },
  { key: 'fadeEvery', label: 'Fade time', hint: 'Noise samples before the volume halves', min: 1, max: 255 },
  { key: 'jitter', label: 'Jitter', hint: 'Wait a random time before each step', min: 0, max: 1, toggle: true },
  { key: 'seed', label: 'Random seed', hint: 'Different noise each time', min: 0, max: 255 },
];

export function renderTrio(p: TrioParams, maxCycles: number): DacStream {
  const dac = new Dac();
  const delay = [p.delay1, p.delay2, p.delay3];
  const level = [p.level1, p.level2, p.level3];
  const slideBy = [p.slide1, p.slide2, p.slide3];
  const every = [p.every1, p.every2, p.every3];
  const end = [p.end1, p.end2, p.end3];
  const count = [...p.firstDelay, p.firstDelay[3]];
  const slides = [...p.firstSlide];
  let sum = 0x80;
  let random = p.seed;
  let quiet = 0; // times the volume has halved
  while (dac.t <= maxCycles) {
    dac.t += 7;
    if (p.jitter) dac.t += 11 + 6 * ((random >> 3) + 1);
    let v = 0;
    for (; v < 4; v++) {
      dac.t += 10;
      count[v] = byte(count[v] - 1);
      if (!count[v]) break;
    }
    if (v === 4) continue;
    if (v < 3) {
      dac.t += (v < 2 ? 7 : 3) + 11;
      if (slides[v]) {
        dac.t += 11;
        slides[v]--;
        if (!slides[v]) {
          dac.t += 30;
          slides[v] = every[v];
          delay[v] = byte(delay[v] + slideBy[v]);
          if (delay[v] === end[v]) return dac.finish(false);
          dac.t += 6;
        }
      }
      count[v] = delay[v];
      sum = byte(sum + level[v]);
      level[v] = byte(-level[v]);
      dac.t += 37 + 2 * quiet;
      dac.write(sum >> quiet);
      dac.t += 13;
      continue;
    }
    dac.t += 7;
    if (!p.noiseDelay && !p.jitter) continue;
    count[3] = p.noiseDelay;
    random = byte(random * 3 + 11);
    dac.t += 30;
    slides[3] = byte(slides[3] - 1);
    if (!slides[3]) {
      slides[3] = p.fadeEvery;
      dac.t += 22;
      if (++quiet === 7) return dac.finish(false);
      dac.t += 5;
    }
    const noise = random & p.noiseLevel & 0x7f;
    dac.t += random & 0x80 ? 14 : 16;
    dac.t += 24 + 2 * quiet;
    dac.write(byte(sum + (random & 0x80 ? -noise : noise)) >> quiet);
    dac.t += 14;
  }
  return dac.finish(true);
}

// ---- storm: noise that swells and fades, with a tone that swoops when the noise reaches set levels

/** When the noise reaches `level`, start a tone at `speed` and change it by `change` every `every` steps until it hits `end`. */
export type Swoop = [level: number, speed: number, change: number, every: number, end: number];

export interface StormParams {
  /** Random numbers drawn before each change in volume. */
  interval: number;
  swell: number;
  fade: number;
  swoops: Swoop[];
  seed: number;
}

export const STORM_SLIDERS: SliderDef<StormParams>[] = [
  { key: 'interval', label: 'Time per level', hint: 'How long the noise stays at each volume', min: 1, max: 255 },
  { key: 'swell', label: 'Swell', hint: 'Volume gained at each step; use a multiple of 4', min: 4, max: 64, format: signed },
  { key: 'fade', label: 'Fade', hint: 'Volume lost at each step', min: 1, max: 32 },
  { key: 'seed', label: 'Random seed', hint: 'Different noise each time', min: 1, max: 65535 },
];

export function renderStorm(p: StormParams, maxCycles: number): DacStream {
  const dac = new Dac();
  const random = new ShiftRegister(p.seed);
  const none: Swoop = [0, 0, 0, 0, 0];
  let next = 1;
  let [trigger, speed, change, every, end] = p.swoops[0] ?? none;
  let tone = 0; // how fast the tone moves
  let toneChange = 0;
  let phase = 0;
  let steps = 14;
  let hiss = 0; // the noise being played
  const write = (before: number) => {
    phase = byte(phase + tone);
    const up = phase < 0x80;
    dac.t += before + 14 + (up ? 0 : 2) + 2;
    dac.write(byte((up ? phase : byte(~phase)) + hiss));
    dac.t += 10;
  };
  for (const [start, step] of [[16, p.swell], [252, -p.fade]]) {
    let volume = start;
    let drawn = 0;
    if (dac.t) dac.t += 3 + 9 + 50 + 3;
    dac.t += 8 + 24;
    for (;;) {
      dac.t += 8 + 27;
      write(9);
      const on = random.next();
      dac.t += 8 + 32 + (on ? 3 : 0);
      write(9);
      const drawing = on ? volume : 0;
      dac.t += 8 + 33;
      hiss = drawing >> 1;
      drawn++;
      write(8);
      dac.t += 8 + 10;
      if (drawn === p.interval) {
        drawn = 0;
        volume = step > 0 ? (volume + step > 255 ? 0 : volume + step) : Math.max(0, volume + step);
        dac.t += 21;
      } else dac.t += 17;
      write(8);
      dac.t += 8 + 13;
      if (!(steps = byte(steps - 1))) {
        steps = every;
        tone = byte(tone + toneChange);
        dac.t += 19;
      } else dac.t += volume ? 13 : 17;
      write(8);
      dac.t += 8 + 10;
      if (tone === end) {
        tone = toneChange = phase = 0;
        const s = p.swoops[next];
        dac.t += 40;
        if (s) { next++; [trigger, speed, change, every, end] = s; dac.t += 77; } else trigger = 0;
      } else {
        dac.t += 11;
        if (!volume) { dac.t += 17; break; }
        dac.t += 5;
      }
      write(8);
      dac.t += 8 + 7;
      if (!trigger) dac.t += 13;
      else if (trigger !== volume) dac.t += 12;
      else {
        dac.t += 7 + 4 + 25;
        trigger = 0;
        tone = speed;
        toneChange = change;
      }
      dac.t += 4;
      if (dac.t > maxCycles) return dac.finish(true);
    }
  }
  return dac.finish(false);
}
