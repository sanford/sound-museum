import { Dac, FRAMES_PER_SECOND, ShiftRegister } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

// In all of these, the constants added to `dac.t` are the original instruction timings.

const signed = (v: number) => (v > 0 ? `+${v}` : String(v));

// ---- crackle: flip the output between full on and full off at random

export interface CrackleParams {
  startDelay: number;
  delayStep: number;
  /** Random decisions made at each delay setting. */
  count: number;
  seed: number;
}

export const CRACKLE_SLIDERS: SliderDef<CrackleParams>[] = [
  { key: 'startDelay', label: 'Starting delay', hint: 'Longer delays make a lower, slower crackle', min: 1, max: 255 },
  { key: 'delayStep', label: 'Delay change', hint: 'Positive falls in pitch, negative rises', min: -16, max: 16, format: signed },
  { key: 'count', label: 'Flips per step', hint: 'Chances to flip before the delay changes', min: 1, max: 128 },
  { key: 'seed', label: 'Random seed', hint: 'A different crackle each time', min: 1, max: 65535 },
];

function crackle(dac: Dac, random: ShiftRegister, p: Omit<CrackleParams, 'seed'>, until: number): boolean {
  dac.t += 11;
  dac.write(0xff);
  dac.t += 4;
  for (let delay = p.startDelay; delay > 0 && delay < 256; delay += p.delayStep) {
    dac.t += 3;
    for (let i = 0; i < p.count; i++) {
      dac.t += 30;
      if (random.next()) {
        dac.t += 6;
        dac.write(dac.level ^ 0xff);
      }
      dac.t += 9 + 6 * delay;
      if (dac.t > until) return false;
    }
    dac.t += 14;
  }
  return true;
}

export function renderCrackle(p: CrackleParams, maxCycles: number): DacStream {
  const dac = new Dac();
  return dac.finish(!crackle(dac, new ShiftRegister(p.seed), p, maxCycles));
}

// ---- burst: random on/off noise that gets quieter and slower

export interface BurstParams {
  level: number;
  fade: number;
  startDelay: number;
  delayStep: number;
  count: number;
  seed: number;
}

export const BURST_SLIDERS: SliderDef<BurstParams>[] = [
  { key: 'level', label: 'Starting level', hint: 'Height of the first noise pulses', min: 1, max: 255 },
  { key: 'fade', label: 'Fade per step', hint: 'Taken off the level after each step', min: 1, max: 32 },
  { key: 'startDelay', label: 'Starting delay', hint: 'Longer delays make rougher, lower noise', min: 1, max: 255 },
  { key: 'delayStep', label: 'Delay change', hint: 'How fast the noise slows down', min: 0, max: 16, format: signed },
  { key: 'count', label: 'Samples per step', hint: 'Random samples before the level drops', min: 1, max: 128 },
  { key: 'seed', label: 'Random seed', hint: 'Different noise each time', min: 1, max: 65535 },
];

function burst(dac: Dac, random: ShiftRegister, p: Omit<BurstParams, 'seed'>, until: number): boolean {
  let delay = p.startDelay;
  for (let level = p.level; level > 0; level -= p.fade) {
    dac.t += 12;
    for (let i = 0; i < p.count; i++) {
      const on = random.next();
      dac.t += on ? 40 : 37;
      dac.write(on ? level : 0);
      dac.t += 10 + 8 * delay;
      if (dac.t > until) return false;
    }
    dac.t += 29;
    delay += p.delayStep;
  }
  return true;
}

export function renderBurst(p: BurstParams, maxCycles: number): DacStream {
  const dac = new Dac();
  return dac.finish(!burst(dac, new ShiftRegister(p.seed), p, maxCycles));
}

/** Stargate's laser. */
export const LASER = { level: 255, fade: 1, startDelay: 1, delayStep: 1, count: 32 };

// ---- rumble: glide towards one random level after another

export interface RumbleParams {
  /** How far the output moves per sample. Slow glides cut the treble. */
  speed: number;
  /** 1 to pick a random speed, up to `speed`, for every glide. */
  randomSpeed: number;
  /** 1 to slow down over time and stop. 0 to run until interrupted. */
  slows: number;
  /** Samples between each slow-down. */
  segment: number;
  /** How gently it slows: speed loses 1/2^n each time. */
  slowShift: number;
  /** Added to every random speed. Robotron's version of this sound has it; Stargate's does not. */
  slowest?: number;
  /** Length in tenths of a second when it doesn't slow down by itself. */
  hold: number;
  seed: number;
}

export const RUMBLE_SLIDERS: SliderDef<RumbleParams>[] = [
  { key: 'speed', label: 'Speed', hint: 'Slower glides sound duller and deeper', min: 1, max: 255 },
  { key: 'randomSpeed', label: 'Random speed', hint: 'Vary the speed of every glide', min: 0, max: 1, toggle: true },
  { key: 'slows', label: 'Die away', hint: 'Slow down over time, then stop', min: 0, max: 1, toggle: true },
  { key: 'hold', label: 'Hold time', hint: 'Used when Die away is off; the original runs until interrupted', min: 1, max: 100, format: (v) => `${(v / 10).toFixed(1)} s` },
  { key: 'segment', label: 'Slow-down interval', hint: 'Samples between slow-downs, when Die away is on', min: 50, max: 4000 },
  { key: 'slowShift', label: 'Slow-down amount', hint: 'Fraction of the speed lost each time', min: 1, max: 6, format: (v) => `1/${2 ** v}` },
  { key: 'seed', label: 'Random seed', hint: 'Different noise each time', min: 1, max: 65535 },
];

/**
 * What to add to every random speed. A random speed of 0 never reaches its next level. In the games' own sounds that
 * hardly matters, as they slow down often, which ends the wait. One that keeps going, or rarely slows down, would
 * stick there and fall silent, so it always gets at least one level per sample. No sound in the games is set up that way.
 */
export const slowestSpeed = (p: Pick<RumbleParams, 'randomSpeed' | 'slows' | 'segment' | 'slowest'>) =>
  p.randomSpeed && (!p.slows || p.segment > 4096) ? Math.max(1, p.slowest ?? 0) : p.slowest;

/**
 * Glide between random levels for `count` samples. `speed` is in 1/256ths of a level per sample.
 * Returns the level it had reached, or undefined if it ran into `until`.
 */
export function glide(dac: Dac, random: ShiftRegister, speed: number, randomSpeed: boolean, count: number, level: number, until: number, slowest?: number): number | undefined {
  let left = count;
  for (;;) {
    random.next(level);
    const target = random.low;
    let step = speed;
    dac.t += 38;
    if (randomSpeed) {
      step = (((speed >> 8) & random.high) << 8) | (speed & 0xff);
      dac.t += 3;
      if (slowest !== undefined) { step += slowest << 8; dac.t += 3; }
    }
    dac.t += 10 + 4;
    // Glide to the target; the fraction starts at the low byte of the speed, as on the original.
    let position = (level << 8) | (speed & 0xff);
    const up = level <= target;
    for (;;) {
      dac.t += 8;
      if (!--left) { dac.t += 7; return level; }
      dac.t += 5;
      dac.write(level);
      position += up ? step : -step;
      dac.t += 10;
      if (position < 0 || position > 0xffff) break;
      level = position >> 8;
      dac.t += 7;
      if (up ? level > target : level <= target) { if (up) dac.t += 4; break; }
      if (dac.t > until) return undefined;
    }
    level = target;
    dac.t += 8;
    dac.write(level);
    dac.t += 4;
    if (dac.t > until) return undefined;
  }
}

export function rumble(dac: Dac, random: ShiftRegister, p: Omit<RumbleParams, 'hold' | 'seed'>, until: number): boolean {
  let speed = p.speed << 8;
  let count = p.segment;
  let level: number | undefined = dac.level;
  dac.t += 27;
  for (;;) {
    level = glide(dac, random, speed, p.randomSpeed === 1, count, level, until, slowestSpeed(p));
    if (level === undefined) return false;
    if (!p.slows) { count = 0x10000; continue; }
    speed -= speed >> p.slowShift;
    if (!(speed >> p.slowShift)) return true; // too slow to slow down any further
    dac.t += 50 + (speed >> 8 ? 0 : 6);
    level = dac.level;
  }
}

export function renderRumble(p: RumbleParams, maxCycles: number, clock: number, level = 0xff): DacStream {
  const dac = new Dac();
  dac.level = level;
  const held = !p.slows && (p.hold / 10) * clock < maxCycles;
  dac.until = held ? (p.hold / 10) * clock : maxCycles;
  const ended = rumble(dac, new ShiftRegister(p.seed), p, dac.until);
  return dac.finish(!ended && !held);
}

// ---- explosion: an optional laser burst, a run of interrupted crackles, then one or more rumbles that die away

export interface ExplosionParams {
  /** Video frames of laser noise at the start. */
  laserFrames: number;
  zaps: number;
  /** Video frames between zaps. */
  zapFrames: number;
  zapDelayStep: number;
  zapCount: number;
  blasts: number;
  /** Video frames before a repeated blast restarts. */
  blastFrames: number;
  speed: number;
  segment: number;
  slowShift: number;
  seed: number;
}

export const EXPLOSION_SLIDERS: SliderDef<ExplosionParams>[] = [
  { key: 'laserFrames', label: 'Laser length', hint: 'Video frames of laser noise at the start', min: 0, max: 60 },
  { key: 'zaps', label: 'Zaps', hint: 'Crackles before the explosion', min: 0, max: 24 },
  { key: 'zapFrames', label: 'Zap length', hint: 'Video frames before the next one cuts in', min: 1, max: 30 },
  { key: 'zapDelayStep', label: 'Zap pitch drop', hint: 'How fast each crackle falls', min: 1, max: 16 },
  { key: 'zapCount', label: 'Zap flips per step', hint: 'Chances to flip before the pitch drops', min: 1, max: 32 },
  { key: 'blasts', label: 'Blasts', hint: 'Times the explosion starts; only the last plays in full', min: 1, max: 8 },
  { key: 'blastFrames', label: 'Blast spacing', hint: 'Video frames between blasts', min: 1, max: 60 },
  { key: 'speed', label: 'Explosion speed', hint: 'Slower sounds duller and deeper', min: 1, max: 255 },
  { key: 'segment', label: 'Slow-down interval', hint: 'Longer makes the explosion last longer', min: 50, max: 4000 },
  { key: 'slowShift', label: 'Slow-down amount', hint: 'Fraction of the speed lost each time', min: 1, max: 6, format: (v) => `1/${2 ** v}` },
  { key: 'seed', label: 'Random seed', hint: 'A different explosion each time', min: 1, max: 65535 },
];

export function renderExplosion(p: ExplosionParams, maxCycles: number, clock: number): DacStream {
  const dac = new Dac();
  const random = new ShiftRegister(p.seed);
  const frame = clock / FRAMES_PER_SECOND;
  let end = 0;
  /** Give a sound a number of video frames, then cut it off. */
  const slot = (frames: number, play: (until: number) => void) => {
    end = Math.min(maxCycles, end + frames * frame);
    dac.until = end;
    play(end);
    dac.t = end;
    dac.until = maxCycles;
  };
  const blast = { speed: p.speed, randomSpeed: 1, slows: 1, segment: p.segment, slowShift: p.slowShift };
  if (p.laserFrames) slot(p.laserFrames, (until) => burst(dac, random, LASER, until));
  for (let i = 0; i < p.zaps; i++) {
    slot(p.zapFrames, (until) => crackle(dac, random, { startDelay: 1, delayStep: p.zapDelayStep, count: p.zapCount }, until));
  }
  for (let i = 1; i < p.blasts; i++) slot(p.blastFrames, (until) => rumble(dac, random, blast, until));
  if (dac.t >= maxCycles) return dac.finish(true);
  return dac.finish(!rumble(dac, random, blast, maxCycles));
}
