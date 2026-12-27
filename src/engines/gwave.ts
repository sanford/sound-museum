import { Dac, FRAMES_PER_SECOND } from './dac.ts';
import { SMOOTH_POINTS, smoothWave, wrap } from './smooth.ts';
import type { DacStream, SliderDef } from './types.ts';

/**
 * The Williams wavetable player, as used on the Stargate sound board.
 *
 * It plays a short waveform over and over, stepping through a list of delays (the pitch
 * pattern). After each pass it can fade the waveform, and after a set of passes it can
 * shift the whole pattern in pitch and go again.
 *
 * All arithmetic is 8-bit and wraps, as on the original CPU. That matters: much of the
 * character comes from samples wrapping around when they are faded below zero.
 */
export interface GWaveParams {
  /** One cycle of the waveform, 0-255 per sample. */
  wave: number[];
  /** Delay per sample for each step of the pattern. Bigger is lower in pitch. */
  pattern: number[];
  /** Waveform cycles played per pattern step. */
  cycles: number;
  /** Passes through the pattern before the pitch shifts. 0 means 256. */
  echoes: number;
  /** Sixteenths of the original waveform subtracted after each pass. */
  echoDecay: number;
  /** Sixteenths subtracted before the first pass. */
  preDecay: number;
  /** Signed amount added to every delay at each pitch shift. 0 means no shifting. */
  sweepStep: number;
  /** The sound ends when this counts down to zero, so 1 means no shifts. 0 means 256. */
  sweepCount: number;
  /** 1 to play the waveform as a continuous curve instead of coarse 8-bit steps. */
  smooth?: number;
  /** Cycles saved at each pitch shift. Later versions of the player skip some checks: 3 for Joust, 7 for Sinistar. */
  quickShift?: number;
  /** 1 for Sinistar's version, which halves every sample on its way out. That takes 2 more cycles. */
  half?: number;
}

const SMOOTH: SliderDef<GWaveParams> = {
  key: 'smooth', label: 'Use formulas', hint: 'Play the waveform as a sum of sine waves instead of coarse steps', min: 0, max: 1, toggle: true,
};

export const GWAVE_SLIDERS: SliderDef<GWaveParams>[] = [
  { key: 'echoes', label: 'Passes', hint: 'Times through the pitch pattern before it shifts', min: 1, max: 256 },
  { key: 'cycles', label: 'Cycles per step', hint: 'Waveform repeats at each pitch', min: 1, max: 32 },
  { key: 'echoDecay', label: 'Fade per pass', hint: 'Subtracted after each pass; samples wrap around below zero', min: 0, max: 15, format: (v) => `${v}/16` },
  { key: 'preDecay', label: 'Fade at start', hint: 'Subtracted before the first pass', min: 0, max: 32, format: (v) => `${v}/16` },
  { key: 'sweepStep', label: 'Pitch shift', hint: 'Added to every delay; positive goes down in pitch', min: -16, max: 16, format: (v) => (v > 0 ? `+${v}` : String(v)) },
  { key: 'sweepCount', label: 'Shift limit', hint: 'Ends the sound when it counts down to zero', min: 1, max: 256 },
  SMOOTH,
];

/** What the player remembers between passes. */
interface GWaveState {
  buffer: number[];
  /** The continuous version of the wave, when `smooth` is on, and how many sixteenths have been faded from it. */
  curve?: number[];
  faded: number;
  /** The slice of the pattern still in range after shifting. */
  first: number;
  end: number;
  offset: number;
  shiftsLeft: number;
}

// The constants added to `dac.t` are the cycle counts of the original instructions, so
// pitch and the tiny gaps between cycles match the hardware exactly.

function fade(dac: Dac, s: GWaveState, wave: number[], sixteenths: number) {
  if (!sixteenths) { dac.t += 11; return; }
  s.faded += sixteenths;
  s.buffer = s.buffer.map((v, i) => (v - sixteenths * (wave[i] >> 4)) & 0xff);
  dac.t += 27 + wave.length * (65 + 12 * sixteenths);
}

function begin(dac: Dac, p: GWaveParams): GWaveState {
  const s: GWaveState = { buffer: p.wave.slice(), curve: p.smooth ? smoothWave(p.wave) : undefined, faded: 0, first: 0, end: p.pattern.length, offset: 0, shiftsLeft: p.sweepCount };
  fade(dac, s, p.wave, p.preDecay);
  return s;
}

/** Play every pass at the current pitch. Returns false if it ran into `until`. */
function playPasses(dac: Dac, s: GWaveState, p: GWaveParams, until: number): boolean {
  dac.t += 7;
  let passes = p.echoes || 256;
  const halve = p.half ? 2 : 0;
  do {
    dac.t += 9;
    for (let step = s.first; step < s.end; step++) {
      dac.t += 36;
      const wait = 6 * (((p.pattern[step] + s.offset) & 0xff) || 256);
      for (let cycle = p.cycles; ;) {
        dac.t += 3;
        if (s.curve) {
          const slice = (s.buffer.length * (25 + halve + wait)) / SMOOTH_POINTS;
          for (const v of s.curve) {
            if (dac.t > until) return false;
            dac.write(wrap(v - s.faded * Math.floor(v / 16)) / (p.half ? 2 : 1));
            dac.t += slice;
          }
        } else for (const v of s.buffer) {
          dac.t += 13 + halve + wait;
          if (dac.t > until) return false;
          dac.write(p.half ? v >> 1 : v);
          dac.t += 12;
        }
        dac.t += 6;
        if (--cycle <= 0) break;
        dac.t += 40;
      }
    }
    dac.t += 24 + 11;
    fade(dac, s, p.wave, p.echoDecay);
    dac.t += 10;
  } while (--passes);
  return true;
}

/**
 * Find the first run of delays that stay between 1 and 255 after adding `amount`.
 * Returns where it starts and ends, or undefined if none are left.
 */
export function keepInRange(dac: Dac, delays: number[], amount: number): [first: number, end: number] | undefined {
  let first = -1;
  let end = delays.length;
  for (let i = 0; i < delays.length; i++) {
    const delay = delays[i] + amount;
    const inRange = delay > 0 && delay < 256;
    dac.t += 13 + 9;
    if (amount > 0 ? inRange : delay !== 0) dac.t += 4;
    dac.t += 6;
    if (inRange && first < 0) { first = i; dac.t += 7; }
    if (!inRange && first >= 0) { end = i; dac.t += 4; break; }
    dac.t += 12;
    if (i === delays.length - 1) dac.t += 6;
  }
  return first < 0 ? undefined : [first, end];
}

/** Shift the whole pattern in pitch. Returns false when the sound is over. */
function shiftPitch(dac: Dac, s: GWaveState, p: GWaveParams): boolean {
  dac.t += 14 - (p.quickShift ?? 0);
  if (!p.sweepStep) return false;
  dac.t += 10;
  s.shiftsLeft = (s.shiftsLeft - 1) & 0xff;
  if (!s.shiftsLeft) return false;
  s.offset = (s.offset + p.sweepStep) & 0xff;
  dac.t += 7 + 6;

  const delays = p.pattern.slice(s.first, s.end);
  const total = s.offset > 0 && p.sweepStep < 0 ? s.offset - 256 : s.offset;
  const kept = keepInRange(dac, delays, total);
  if (!kept) return false;
  s.end = s.first + kept[1];
  s.first += kept[0];

  dac.t += 12;
  if (p.echoDecay) {
    s.buffer = p.wave.slice();
    s.faded = 0;
    dac.t += 8 + 57 + 43 * p.wave.length + 11;
    fade(dac, s, p.wave, p.preDecay);
  }
  dac.t += 3;
  return true;
}

export function renderGWave(p: GWaveParams, maxCycles: number): DacStream {
  const dac = new Dac();
  if (!p.wave.length || !p.pattern.length) return dac.finish(false);
  const s = begin(dac, p);
  dac.t = 0;
  do {
    if (!playPasses(dac, s, p, maxCycles)) return dac.finish(true);
  } while (shiftPitch(dac, s, p));
  return dac.finish(false);
}

/**
 * The wavetable player's retrigger mode: the game restarts the sound every few video frames,
 * and each restart shifts the pitch and cuts off whatever was playing.
 */
export interface RetriggerParams extends GWaveParams {
  slowHits: number;
  slowFrames: number;
  fastHits: number;
  fastFrames: number;
}

export const RETRIGGER_SLIDERS: SliderDef<RetriggerParams>[] = [
  { key: 'slowHits', label: 'Slow triggers', hint: 'Restarts in the first half', min: 1, max: 128 },
  { key: 'slowFrames', label: 'Slow spacing', hint: 'Video frames between them', min: 1, max: 12 },
  { key: 'fastHits', label: 'Fast triggers', hint: 'Restarts in the second half', min: 0, max: 192 },
  { key: 'fastFrames', label: 'Fast spacing', hint: 'Video frames between them', min: 1, max: 12 },
  ...GWAVE_SLIDERS.filter((s) => ['cycles', 'sweepStep', 'preDecay', 'smooth'].includes(s.key)),
];

export function renderRetriggered(p: RetriggerParams, maxCycles: number, clock: number): DacStream {
  const dac = new Dac();
  if (!p.wave.length || !p.pattern.length) return dac.finish(false);
  const s = begin(dac, p);
  let end = 0;
  for (let hit = 0; hit < p.slowHits + p.fastHits; hit++) {
    if (hit) dac.t = end;
    end += ((hit < p.slowHits ? p.slowFrames : p.fastFrames) * clock) / FRAMES_PER_SECOND;
    if (end > maxCycles) return dac.finish(true);
    if (hit === 0 || shiftPitch(dac, s, p)) playPasses(dac, s, p, end);
  }
  dac.t = end;
  return dac.finish(false);
}
