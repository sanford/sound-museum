import { Dac, ShiftRegister } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

/**
 * Joust's wing beats and footsteps: random clicks whose volume and speed both change in steps.
 * The constants added to `dac.t` are the original instruction timings.
 */
export interface FlutterParams {
  delay: number;
  /** Added to the delay after each step: 1, 0 or -1. */
  delayStep: number;
  level: number;
  /** Added to the level after each step. The sound ends when the level reaches exactly 0, wrapping at 256. */
  levelStep: number;
  /** Random samples in each step. */
  count: number;
  seed: number;
}

export interface FlapParams extends FlutterParams {
  delay2: number;
  delayStep2: number;
  level2: number;
  levelStep2: number;
  count2: number;
}

const signed = (v: number) => (v > 0 ? `+${v}` : String(v));
const seed: SliderDef<FlutterParams> = { key: 'seed', label: 'Random seed', hint: 'A different scatter of clicks', min: 1, max: 65535 };

export const FLUTTER_SLIDERS: SliderDef<FlutterParams>[] = [
  { key: 'delay', label: 'Starting delay', hint: 'Longer delays sound lower', min: 1, max: 128 },
  { key: 'delayStep', label: 'Delay change', hint: 'Added after each step', min: -1, max: 1, format: signed },
  { key: 'level', label: 'Starting level', hint: 'How loud it begins', min: 8, max: 248 },
  { key: 'levelStep', label: 'Level change', hint: 'Added after each step, until the level gets to 0', min: -64, max: 64, format: signed },
  { key: 'count', label: 'Samples per step', hint: 'How long each step lasts', min: 1, max: 64 },
  seed,
];

export const FLAP_SLIDERS: SliderDef<FlapParams>[] = [
  { key: 'delay', label: 'Swell delay', hint: 'Longer delays sound lower', min: 1, max: 128 },
  { key: 'delayStep', label: 'Swell delay change', hint: 'Added after each step', min: -1, max: 1, format: signed },
  { key: 'level', label: 'Swell level', hint: 'How loud it begins', min: 8, max: 248 },
  { key: 'levelStep', label: 'Swell level change', hint: 'Added after each step', min: 1, max: 64, format: signed },
  { key: 'count', label: 'Swell samples', hint: 'How long each step lasts', min: 1, max: 64 },
  { key: 'delay2', label: 'Fade delay', hint: 'Where the second half starts', min: 1, max: 128 },
  { key: 'delayStep2', label: 'Fade delay change', hint: 'Added after each step', min: -1, max: 1, format: signed },
  { key: 'level2', label: 'Fade level', hint: 'How loud the second half begins', min: 8, max: 248 },
  { key: 'levelStep2', label: 'Fade level change', hint: 'Added after each step', min: -64, max: -1, format: signed },
  { key: 'count2', label: 'Fade samples', hint: 'How long each step lasts', min: 1, max: 64 },
  seed,
];

/** The level once it has moved past either end counts as silent, so odd settings still finish. */
const next = (level: number, step: number) => { const v = level + step; return v <= 0 || v >= 256 ? 0 : v; };

function flutter(dac: Dac, p: FlutterParams, until: number): boolean {
  const random = new ShiftRegister(p.seed);
  let { delay, level } = p;
  let wait = delay;
  let out = 0;
  while (level && p.levelStep) {
    for (let i = 0; i < p.count; i++) {
      dac.t += 48 * (wait - 1) + 51 + 7;
      if (dac.t > until) return false;
      dac.write(out);
      const bit = random.next();
      out = bit ? level : 0;
      dac.t += 130 + (bit ? 3 : 0);
      wait = delay;
    }
    level = next(level, p.levelStep);
    dac.t += 4 + 10;
    if (p.delayStep > 0) dac.t += 14; else if (p.delayStep < 0) dac.t += 20;
    // A slower delay only counts from the sample after next
    const changed = Math.max(1, delay + p.delayStep);
    wait = p.delayStep < 0 ? changed : delay;
    delay = changed;
  }
  return true;
}

export function renderFlutter(p: FlutterParams, maxCycles: number): DacStream {
  const dac = new Dac();
  return dac.finish(!flutter(dac, p, maxCycles));
}

export function renderFlap(p: FlapParams, maxCycles: number): DacStream {
  const dac = new Dac();
  if (!flutter(dac, p, maxCycles)) return dac.finish(true);
  dac.t += 113;
  return dac.finish(!flutter(dac, { delay: p.delay2, delayStep: p.delayStep2, level: p.level2, levelStep: p.levelStep2, count: p.count2, seed: p.seed }, maxCycles));
}
