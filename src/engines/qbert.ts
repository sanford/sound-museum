import { Dac } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

// Q*bert's sounds. Nearly all of them walk through a stored sine wave and change the size of the stride.
// In all of these, the constants added to `dac.t` are the original instruction timings.

const curve = (i: number) => Math.floor(127.97 + 126.87 * Math.cos((2 * Math.PI * (i - 0.14)) / 256));
/** One cycle of a sine in 256 steps. The program stores it as a list, and this gives exactly the same numbers. */
export const SINE = Array.from({ length: 256 }, (_, i) => (i < 128 ? curve(i) : 255 - curve(i - 128)));
/** The same in 16 steps. */
export const ROUGH_SINE = [254, 245, 217, 176, 128, 79, 38, 10, 1, 10, 38, 79, 127, 176, 217, 245];

/** Q*bert's random numbers: 24 bits that shuffle along, with the new one made from two of the old. */
export class Shuffle {
  state: number;
  constructor(seed: number) { this.state = seed << 8; }
  next(): number {
    const top = ((this.state >> 5) ^ this.state) & 1;
    this.state = (top << 23) | (this.state >> 1);
    return this.state & 255;
  }
}

// ---- hop: a climb that keeps falling back

export interface HopParams { size: number; climb: number }
export const HOP_SLIDERS: SliderDef<HopParams>[] = [
  { key: 'size', label: 'Size', hint: 'Bigger is longer, and starts slower', min: 3, max: 12 },
  { key: 'climb', label: 'Climb', hint: 'How fast the pitch rises', min: 1, max: 40 },
];
export function renderHop(p: HopParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0, stride = 0, left = p.size * 257, count = 0x101;
  for (;;) {
    count++;
    left -= (left >> 11) | 1;
    if (left >> 8 === 1) return dac.finish(false);
    stride += p.climb;
    stride &= ((count >> 8) << 8) | 255;
    dac.t += 80 + 7 * (left >> 8);
    phase = (phase + stride) & 0xffff;
    dac.t += 34;
    dac.write(ROUGH_SINE[(phase >> 8) & 15] >> 1);
    dac.t += 3;
    if (dac.t > maxCycles) return dac.finish(true);
  }
}

// ---- spring: a pulse that gets narrower

export interface SpringParams { stride: number; start: number; squeeze: number }
export const SPRING_SLIDERS: SliderDef<SpringParams>[] = [
  { key: 'stride', label: 'Stride', hint: 'Bigger is higher', min: 200, max: 16000 },
  { key: 'start', label: 'Cut', hint: 'Where to cut the wave at the start. Higher is a wider gap', min: 1, max: 15 },
  { key: 'squeeze', label: 'Squeeze', hint: 'How fast the gap closes', min: 1, max: 40 },
];
export function renderSpring(p: SpringParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0, cut = p.start * 257;
  for (;;) {
    dac.t += 6 + 7 * ((cut >> 8) & 15 || 256) + 18;
    cut -= p.squeeze;
    if (cut < 0) return dac.finish(false);
    phase = (phase + p.stride) & 0xffff;
    const out = SINE[phase >> 8] >= cut >> 8;
    dac.t += 31 + (out ? 38 : 7) + 6;
    dac.write(out ? 127 : 0);
    dac.t += 3;
    if (dac.t > maxCycles) return dac.finish(true);
  }
}

// ---- swoop: the pitch falls, then comes back

export interface SwoopParams { stride: number; fall: number; rise: number; turn: number }
export const SWOOP_SLIDERS: SliderDef<SwoopParams>[] = [
  { key: 'stride', label: 'Starting stride', hint: 'Bigger is higher', min: 8, max: 1000 },
  { key: 'fall', label: 'Fall', hint: 'How fast the pitch drops', min: 1, max: 255 },
  { key: 'turn', label: 'Turning point', hint: 'The stride where it turns around', min: 1, max: 100 },
  { key: 'rise', label: 'Rise', hint: 'How fast it climbs back', min: 4, max: 255 },
];
export function renderSwoop(p: SwoopParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0, stride = p.stride * 256 + (p.stride & 255);
  const step = () => {
    phase = (phase + (stride >> 8)) & 0xffff;
    dac.t += 34;
    dac.write(ROUGH_SINE[(phase >> 8) & 15] >> 1);
    dac.t += 3;
  };
  for (;;) {
    stride -= p.fall;
    dac.t += 27;
    if (stride < p.turn * 256) { dac.t += 10; break; }
    dac.t += stride >= 0x10000 ? 3 : 9;
    step();
    if (dac.t > maxCycles) return dac.finish(true);
  }
  for (;;) {
    stride += p.rise;
    if (stride >= 0x10000) return dac.finish(false);
    dac.t += 31;
    step();
    if (dac.t > maxCycles) return dac.finish(true);
  }
}

// ---- ping: a short note that bends upward

export interface PingParams { stride: number; end: number; climb: number }
export const PING_SLIDERS: SliderDef<PingParams>[] = [
  { key: 'stride', label: 'Starting stride', hint: 'Bigger is higher', min: 1, max: 1000 },
  { key: 'end', label: 'Last stride', hint: 'The note stops when it gets here', min: 2, max: 1023 },
  { key: 'climb', label: 'Climb', hint: 'How fast the pitch rises. Slower is longer', min: 4, max: 255 },
];
export function renderPing(p: PingParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0, stride = p.stride * 256;
  for (;;) {
    stride += p.climb;
    if (stride >> 8 >= p.end) return dac.finish(false);
    dac.t += 35;
    phase = (phase + (stride >> 8)) & 0xffff;
    dac.t += 37;
    dac.write(ROUGH_SINE[(phase >> 8) & 15] >> 1);
    dac.t += 3;
    if (dac.t > maxCycles) return dac.finish(true);
  }
}

// ---- thwack: so short that it is nearly a click

export interface ThwackParams { stride: number; end: number; fall: number }
export const THWACK_SLIDERS: SliderDef<ThwackParams>[] = [
  { key: 'stride', label: 'Starting stride', hint: 'Bigger is higher', min: 300, max: 16000 },
  { key: 'end', label: 'Last stride', hint: 'It stops when it gets here', min: 1, max: 15999 },
  { key: 'fall', label: 'Fall', hint: 'How fast the pitch drops', min: 20, max: 4000 },
];
export function renderThwack(p: ThwackParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0, stride = p.stride * 256;
  for (;;) {
    stride -= p.fall;
    if (stride < p.end * 256) return dac.finish(false);
    dac.t += 53;
    phase = (phase + (stride >> 8)) & 0xffff;
    dac.t += 10;
    dac.write(SINE[phase >> 8]);
    dac.t += 3;
    if (dac.t > maxCycles) return dac.finish(true);
  }
}

// ---- scramble: random notes, with some of the bits switched off

export interface ScrambleParams { notes: number; high: number; seed: number }
export const SCRAMBLE_SLIDERS: SliderDef<ScrambleParams>[] = [
  { key: 'notes', label: 'Notes', hint: 'How many random notes to play', min: 1, max: 1024 },
  { key: 'high', label: 'Highest bits', hint: 'Which big strides are allowed, as the bits of a number', min: 0, max: 63 },
  { key: 'seed', label: 'Random seed', hint: 'Different notes each time', min: 1, max: 65535 },
];
export function renderScramble(p: ScrambleParams, maxCycles: number): DacStream {
  const dac = new Dac();
  const random = new Shuffle(p.seed);
  let phase = 0;
  for (let n = p.notes - 1; n >= 0; n--) {
    let left = random.next();
    const low = random.next(), stride = ((random.next() & p.high) << 8) | low;
    dac.t += 163;
    if (n < p.notes - 1) dac.t += 2 + 18 + 3;
    do {
      phase = (phase + stride) & 0xffff;
      dac.t += 33;
      dac.write(SINE[phase >> 8] & n & 255);
      dac.t += 8;
      left = (left - 1) & 255;
    } while (left < 128);
    dac.t -= 3;
    if (dac.t > maxCycles) return dac.finish(true);
  }
  return dac.finish(false);
}

// ---- splat: random clicks, jumping between long and short

export interface SplatParams { leap: number; seed: number }
export const SPLAT_SLIDERS: SliderDef<SplatParams>[] = [
  { key: 'leap', label: 'Leap', hint: 'How far to jump between lengths', min: 0, max: 126 },
  { key: 'seed', label: 'Random seed', hint: 'Different clicks each time', min: 1, max: 65535 },
];
export function renderSplat(p: SplatParams, maxCycles: number): DacStream {
  const dac = new Dac();
  const random = new Shuffle(p.seed);
  // An odd leap lands on every number from 0 to 255 before it comes round again
  const leap = p.leap * 2 + 1;
  for (let wait = leap; wait !== 255; wait = (wait + leap) & 255) {
    dac.t += 29;
    for (let level = 255 - wait; level >= 0; level -= wait || 1) {
      const on = random.next() & 1;
      dac.t += 59;
      dac.write(on ? level : 0);
      dac.t += (on ? 3 : 0) + 3 + 7 * (wait || 256) - 1 + 4 + 14;
      if (dac.t > maxCycles) return dac.finish(true);
    }
    dac.t += 2;
  }
  return dac.finish(false);
}

// ---- whistle: a long slide down

export interface WhistleParams { stride: number; fall: number; floor: number; count: number }
export const WHISTLE_SLIDERS: SliderDef<WhistleParams>[] = [
  { key: 'stride', label: 'Starting stride', hint: 'Bigger is higher', min: 1000, max: 16000 },
  { key: 'fall', label: 'Fall', hint: 'How fast the pitch drops', min: 0, max: 150 },
  { key: 'floor', label: 'Floor', hint: 'Cut off everything below this level', min: 0, max: 250 },
  { key: 'count', label: 'Length', hint: 'How many numbers to send', min: 100, max: 40000 },
];
export function renderWhistle(p: WhistleParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0, stride = p.stride * 256 + (p.stride & 255);
  for (let i = 0; i < p.count; i++) {
    stride = Math.max(0, stride - p.fall);
    phase = (phase + (stride >> 8)) & 0xffff;
    dac.t += 67;
    dac.write(Math.max(p.floor, SINE[phase >> 8]));
    // The program is also changing the pitch of the voice chip, which turns round once
    dac.t += i === 2415 ? 42 : 35;
    if (dac.t > maxCycles) return dac.finish(true);
  }
  return dac.finish(false);
}

// ---- chime: a bell that rings again and again, softer each time

export interface ChimeParams { stride: number; thin: number; fade: number; softer: number }
export const CHIME_SLIDERS: SliderDef<ChimeParams>[] = [
  { key: 'stride', label: 'Stride', hint: 'Bigger is higher', min: 500, max: 24000 },
  { key: 'thin', label: 'Thinning', hint: 'How fast the pulse gets narrower', min: 0, max: 100 },
  { key: 'fade', label: 'Fade', hint: 'How fast each ring dies away', min: 10, max: 255 },
  { key: 'softer', label: 'Softer', hint: 'How much softer each ring is than the last', min: 8, max: 255 },
];
export function renderChime(p: ChimeParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0, edge = 0, volume = 0xffff;
  for (let ring = 255; ring >= 0; ring -= p.softer) {
    for (;;) {
      dac.t += 18;
      volume -= p.fade;
      if (volume < 0) break;
      edge = (edge + p.thin) & 0xffff;
      phase = (phase + p.stride) & 0xffff;
      const loud = volume >> 8, out = phase >> 8 >= edge >> 8;
      dac.t += 2 + 18 + 20 + 3 + 7 + 3 + (!out && loud ? 9 : loud ? 8 : 13) + 6;
      dac.write((out ? loud : 0) >> 1);
      dac.t += 3;
      if (dac.t > maxCycles) return dac.finish(true);
    }
    dac.t += 21;
    volume = Math.max(0, ring - p.softer) * 256 + ((volume + 65536) & 255);
  }
  return dac.finish(false);
}

// ---- ride: climbs that get higher and quicker

export interface RideParams { climb: number; low: number; high: number; top: number; fade: number }
export const RIDE_SLIDERS: SliderDef<RideParams>[] = [
  { key: 'climb', label: 'Climb', hint: 'How fast the pitch rises', min: 40, max: 1000 },
  { key: 'low', label: 'Low step', hint: 'How much higher each climb begins', min: 0, max: 255 },
  { key: 'high', label: 'High step', hint: 'How much higher each climb ends', min: 40, max: 255 },
  { key: 'top', label: 'Top', hint: 'It is over when a climb gets this high', min: 9, max: 60 },
  { key: 'fade', label: 'Fade', hint: 'How fast it gets softer', min: 0, max: 250 },
];
export function renderRide(p: RideParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0, stride = 0x7f0000, low = 0x200, high = 0x800, volume = 0xffffff;
  for (;;) {
    volume = Math.max(0, volume - p.fade);
    stride += p.climb;
    dac.t += 55;
    if (stride >> 16 >= high >> 8) {
      high += p.high;
      dac.t += 25;
      if (high >> 8 >= p.top) return dac.finish(false);
      low += p.low;
      stride = ((low >> 8) << 16) | (stride & 0xffff);
      dac.t += 24;
    } else dac.t += 3;
    phase = (phase + (stride >> 8)) & 0xffff;
    dac.t += 35;
    dac.write((SINE[phase >> 8] & (volume >> 16)) >> 1);
    dac.t += 3;
    if (dac.t > maxCycles) return dac.finish(true);
  }
}

// ---- twinkle: notes from a list, plucked quicker and quicker

export interface TwinkleParams { pattern: number[]; fade: number; hurry: number; last: number }
export const TWINKLE_SLIDERS: SliderDef<TwinkleParams>[] = [
  { key: 'fade', label: 'Fade', hint: 'How fast each note dies away at the start', min: 10, max: 120 },
  { key: 'hurry', label: 'Hurry', hint: 'How much faster they die away each time round', min: 1, max: 40 },
  { key: 'last', label: 'Last fade', hint: 'It is over when the fade is this fast', min: 11, max: 255 },
];
/** One plucked note. The program works out the volume as a pattern of bits to let through. */
function pluck(dac: Dac, at: { phase: number }, stride: number, fade: number) {
  for (let volume = 0xffff - fade; volume >= 0; volume -= fade) {
    at.phase = (at.phase + stride) & 0xffff;
    dac.t += 58;
    dac.write((ROUGH_SINE[(at.phase >> 8) & 15] & (volume >> 8)) >> 1);
    dac.t += 3;
  }
  dac.t += 19 + 3;
}
/** The program counts down before every note. */
const REST = 8 + 258 * 21 - 1 + 8 + 3;
export function renderTwinkle(p: TwinkleParams, maxCycles: number): DacStream {
  const dac = new Dac();
  const at = { phase: 0 };
  let fade = p.fade;
  for (let n = 1; ; n++) {
    const place = n % 8;
    dac.t += REST + 3 + 5 + 3 + 2 + 3 + 2 + 2 + 4 + 3 + 2 + 4 + 3 + 3;
    if (place === 0) {
      fade += p.hurry;
      dac.t += 2 + 2 + 3 + 2 + 3 + 2;
      if (fade >= p.last) return dac.finish(false);
      dac.t += 2;
    } else dac.t += 3;
    dac.t += 3;
    pluck(dac, at, p.pattern[place % p.pattern.length], fade);
    if (dac.t > maxCycles) return dac.finish(true);
  }
}

// ---- unwind: pairs of notes an octave apart, sinking

export interface UnwindParams { stride: number; sink: number; last: number; fade: number }
export const UNWIND_SLIDERS: SliderDef<UnwindParams>[] = [
  { key: 'stride', label: 'Starting stride', hint: 'Bigger is higher', min: 60, max: 1200 },
  { key: 'sink', label: 'Sink', hint: 'How much lower each pair is', min: 5, max: 200 },
  { key: 'last', label: 'Last stride', hint: 'It is over when it sinks below this', min: 1, max: 255 },
  { key: 'fade', label: 'Fade', hint: 'How fast each note dies away', min: 20, max: 255 },
];
export function renderUnwind(p: UnwindParams, maxCycles: number): DacStream {
  const dac = new Dac();
  const at = { phase: 0 };
  let base = p.stride;
  for (let half = false; ; half = !half) {
    const stride = half ? base >> 1 : base;
    dac.t += REST + 2 + 3 + 12 + 3;
    if (half) dac.t += 2 + 2 + 3 + 10 + 3;
    else {
      base -= p.sink;
      dac.t += 3 + 5 + 18;
      if (base < p.last) return dac.finish(false);
      dac.t += base > 255 ? 6 : 13;
    }
    pluck(dac, at, stride, p.fade);
    if (dac.t > maxCycles) return dac.finish(true);
  }
}

// ---- octaves: one note, doubled again and again

export interface OctavesParams { stride: number; fade: number; jumps: number }
export const OCTAVES_SLIDERS: SliderDef<OctavesParams>[] = [
  { key: 'stride', label: 'Stride', hint: 'Bigger is higher', min: 100, max: 1000 },
  { key: 'fade', label: 'Fade', hint: 'How fast the volume falls. Slower is longer', min: 4, max: 100 },
  { key: 'jumps', label: 'Jumps', hint: 'How many times the note doubles', min: 1, max: 7 },
];
export function renderOctaves(p: OctavesParams, maxCycles: number): DacStream {
  const dac = new Dac();
  let phase = 0, stride = p.stride, volume = 0xffff;
  for (let jumps = -1; ;) {
    volume = (volume - p.fade) & 0xffff;
    dac.t += 20;
    if ((volume >> 8) & 127) {
      phase = (phase + stride) & 0xffff;
      dac.t += 35;
      dac.write(SINE[phase >> 8] & (volume >> 8));
      dac.t += 3;
      if (dac.t > maxCycles) return dac.finish(true);
      continue;
    }
    volume = (volume - 256) & 0xffff;
    jumps++;
    if (jumps === 0) { stride /= 2; dac.t += 40; } else {
      stride *= 2;
      dac.t += 36;
      if (jumps >= p.jumps) return dac.finish(false);
    }
  }
}
