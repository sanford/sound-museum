import type { DacStream, SliderDef } from './types.ts';

/**
 * The Williams wavetable player, as used on the Stargate sound board.
 *
 * It plays a short waveform over and over, stepping through a list of delays (the pitch
 * pattern). After each pass it can fade the waveform, and after a set of passes it can
 * shift the whole pattern in pitch and go again.
 *
 * All arithmetic is 8-bit and wraps, as on the original CPU. That matters: much of the
 * character comes from samples wrapping round when they are faded below zero.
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
}

export const GWAVE_SLIDERS: SliderDef<GWaveParams>[] = [
  { key: 'echoes', label: 'Passes', hint: 'Times through the pitch pattern before it shifts', min: 1, max: 256 },
  { key: 'cycles', label: 'Cycles per step', hint: 'Waveform repeats at each pitch', min: 1, max: 32 },
  { key: 'echoDecay', label: 'Fade per pass', hint: 'Subtracted after each pass; samples wrap round below zero', min: 0, max: 15, format: (v) => `${v}/16` },
  { key: 'preDecay', label: 'Fade at start', hint: 'Subtracted before the first pass', min: 0, max: 32, format: (v) => `${v}/16` },
  { key: 'sweepStep', label: 'Pitch shift', hint: 'Added to every delay; positive goes down in pitch', min: -16, max: 16, format: (v) => (v > 0 ? `+${v}` : String(v)) },
  { key: 'sweepCount', label: 'Shift limit', hint: 'Ends the sound when it counts down to zero', min: 1, max: 256 },
];

/**
 * Render to DAC writes. The constants added to `t` are the cycle counts of the original
 * instructions, so pitch and the tiny gaps between cycles match the hardware exactly.
 */
export function renderGWave(p: GWaveParams, maxCycles: number): DacStream {
  const { wave, pattern } = p;
  const times: number[] = [];
  const values: number[] = [];
  const size = wave.length;
  let buffer = wave.slice();
  let t = 0;
  let first = 0; // the slice of the pattern still in range after shifting
  let end = pattern.length;
  let offset = 0;
  let shiftsLeft = p.sweepCount;

  const finish = (truncated: boolean): DacStream => ({ times, values, length: t, truncated });

  const fade = (sixteenths: number) => {
    if (!sixteenths) { t += 11; return; }
    buffer = buffer.map((v, i) => (v - sixteenths * (wave[i] >> 4)) & 0xff);
    t += 27 + size * (65 + 12 * sixteenths);
  };

  fade(p.preDecay);
  t = 0;

  if (!size || !pattern.length) return finish(false);

  for (;;) {
    t += 7;
    let passes = p.echoes || 256;
    do {
      t += 9;
      for (let step = first; step < end; step++) {
        t += 36;
        const wait = 6 * (((pattern[step] + offset) & 0xff) || 256);
        for (let cycle = p.cycles; ;) {
          t += 3;
          for (let i = 0; i < size; i++) {
            t += 13 + wait;
            times.push(t);
            values.push(buffer[i]);
            t += 12;
          }
          t += 6;
          if (t > maxCycles) return finish(true);
          if (--cycle <= 0) break;
          t += 40;
        }
      }
      t += 24 + 11;
      fade(p.echoDecay);
      t += 10;
    } while (--passes);

    t += 14;
    if (!p.sweepStep) return finish(false);
    t += 10;
    shiftsLeft = (shiftsLeft - 1) & 0xff;
    if (!shiftsLeft) return finish(false);
    offset = (offset + p.sweepStep) & 0xff;
    t += 7 + 6;

    // Keep only the first run of pattern steps whose shifted delay hasn't wrapped.
    let newFirst = -1;
    let newEnd = end;
    for (let i = first; i < end; i++) {
      const sum = offset + pattern[i];
      let inRange: boolean;
      t += 13 + 9;
      if (p.sweepStep > 0) {
        inRange = sum <= 0xff;
        if (inRange) t += 4;
      } else {
        inRange = sum > 0x100;
        if (sum !== 0x100) t += 4;
      }
      t += 6;
      if (inRange && newFirst < 0) { newFirst = i; t += 7; }
      if (!inRange && newFirst >= 0) { newEnd = i; t += 4; break; }
      t += 12;
      if (i === end - 1) t += 6;
    }
    if (newFirst < 0) return finish(false);
    first = newFirst;
    end = newEnd;

    t += 12;
    if (p.echoDecay) {
      buffer = wave.slice();
      t += 8 + 57 + 43 * size;
      t += 11;
      fade(p.preDecay);
    }
    t += 3;
  }
}
