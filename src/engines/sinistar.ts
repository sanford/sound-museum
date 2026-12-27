import { Dac, ShiftRegister } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

// In all of these, the constants added to `dac.t` are the original instruction timings.

// ---- organ: square waves an octave apart, made by counting

export interface OrganParams {
  /** Which bits of the counter to listen to. Each one is a square wave an octave below the last. */
  voices: number;
  delay1: number; delay2: number; delay3: number;
  /** Samples in each note. */
  count1: number; count2: number; count3: number;
}

export const ORGAN_SLIDERS: SliderDef<OrganParams>[] = [
  { key: 'voices', label: 'Voices', hint: 'Which octaves to add together, as the bits of a number', min: 1, max: 127 },
  ...([1, 2, 3] as const).flatMap((n): SliderDef<OrganParams>[] => [
    { key: `delay${n}`, label: `Note ${n} delay`, hint: 'Longer delays sound lower', min: 2, max: 120 },
    { key: `count${n}`, label: `Note ${n} length`, hint: 'Samples in the note', min: 1, max: 12000 },
  ]),
];

/** The organ's pause is built from instructions of 2 and 3 ticks, so it can be any length but 1. */
export function renderOrgan(p: OrganParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let counter = 0;
  for (const [delay, count] of [[p.delay1, p.count1], [p.delay2, p.count2], [p.delay3, p.count3]]) {
    // Before each note, the original writes that pause into memory as a little program
    dac.t += 102 + (delay % 2 ? 35 + 15 * (delay - 3) : 6 + 15 * delay);
    for (let i = 0; i < count; i++) {
      dac.t += 58;
      if (dac.t > maxCycles) return dac.finish(true);
      counter = (counter + 1) & 0xff;
      let on = 0;
      for (let bit = 0; bit < 7; bit++) on += ((counter & p.voices) >> bit) & 1;
      dac.write((on * 32) & 0xff);
      dac.t += 8 + (i < count - 1 ? 3 + delay + 3 : 0);
    }
  }
  return dac.finish(false);
}

// ---- drone: two levels, drifting apart and together

export interface DroneParams {
  delay: number;
  low: number;
  high: number;
  /** Length in tenths of a second. The original runs until it is stopped. */
  hold: number;
}

export const DRONE_SLIDERS: SliderDef<DroneParams>[] = [
  { key: 'delay', label: 'Delay', hint: 'Longer delays sound lower', min: 1, max: 256 },
  { key: 'low', label: 'Loudest level', hint: 'Lower is louder, because it is farther from its opposite', min: 0, max: 126 },
  { key: 'high', label: 'Quietest level', hint: 'At 127 the two levels meet and the sound almost vanishes', min: 1, max: 127 },
  { key: 'hold', label: 'Hold time', hint: 'The original runs until it is stopped', min: 1, max: 300, format: (v) => `${(v / 10).toFixed(1)} s` },
];

export function renderDrone(p: DroneParams, maxCycles: number, clock: number): DacStream {
  const dac = new Dac();
  const end = Math.min(maxCycles, (p.hold / 10) * clock);
  const high = Math.max(p.high, p.low + 1);
  const half = 3 + 122 * p.delay;
  let level = p.low;
  let step = 1;
  dac.until = end;
  dac.write(level);
  while (dac.t <= end) {
    dac.t += half + 6;
    dac.write(255 - level);
    dac.t += half + 6;
    dac.write(level);
    level += step;
    dac.t += 6;
    dac.write(level);
    dac.t += 10;
    if (level === p.low) dac.t += 4;
    if (level === high || level === p.low) step = -step;
  }
  dac.t = end;
  return dac.finish(false);
}

// ---- static: flips at random moments, at one volume after another

export interface StaticParams {
  /** Starting level of each burst. The farther from 127, the louder. */
  pattern: number[];
  flips: number;
  seed: number;
  /** 1 if the levels are worked out in rounds of three, which takes a little longer than reading a list. */
  rounds?: number;
}

export const STATIC_SLIDERS: SliderDef<StaticParams>[] = [
  { key: 'flips', label: 'Flips', hint: 'Flips in each burst', min: 1, max: 255 },
  { key: 'seed', label: 'Random seed', hint: 'Different crackles each time', min: 1, max: 65535 },
];

export function renderStatic(p: StaticParams, maxCycles: number): DacStream {
  const dac = new Dac();
  const random = new ShiftRegister(p.seed);
  /** This generator mixes its bits a little differently from the usual one. */
  const roll = () => {
    const mixed = (random.low >> 1) ^ random.low;
    const bit = (mixed >> 1) & 1;
    const carry = random.high & 1;
    random.high = (bit << 7) | (random.high >> 1);
    random.low = (carry << 7) | (random.low >> 1);
    dac.t += 8 + 29;
    return mixed >> 2;
  };
  for (const [n, level] of p.pattern.entries()) {
    dac.write(level);
    dac.t += 3;
    for (let i = 0; i < p.flips; i++) {
      for (let n = roll() || 256; n; n--) {
        dac.t += 6;
        for (let k = 0; k < 3; k++) { roll(); dac.t += 6; }
        dac.t += 10;
      }
      roll();
      dac.t += 6 + 6;
      if (dac.t > maxCycles) return dac.finish(true);
      dac.write(dac.level ^ 0xff);
      dac.t += 8;
    }
    dac.t += p.rounds ? (n % 3 === 2 ? 36 : 31) : 21;
  }
  return dac.finish(false);
}
