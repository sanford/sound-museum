import { Dac } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

/** A steady tone whose pulse width sweeps from one extreme to the other. */
export interface PulseParams {
  /** Wait between counts; sets the pitch. */
  delay: number;
  /** Counts per cycle, and also the number of cycles: the pulse edge moves one count each cycle. */
  steps: number;
}

export const PULSE_SLIDERS: SliderDef<PulseParams>[] = [
  { key: 'delay', label: 'Delay', hint: 'Longer is lower in pitch', min: 1, max: 100 },
  { key: 'steps', label: 'Steps', hint: 'Fewer is higher and shorter', min: 8, max: 256 },
];

export function renderPulse(p: PulseParams, maxCycles: number): DacStream {
  const dac = new Dac();
  dac.t += 7;
  dac.write(0);
  dac.t += 4;
  for (let edge = 0; edge < p.steps; edge++) {
    dac.t += 2;
    for (let i = 0; i < p.steps; i++) {
      dac.t += 7;
      if (i === edge) { dac.t += 6; dac.write(dac.level ^ 0xff); }
      dac.t += 8 + 6 * p.delay;
    }
    dac.t += 6;
    dac.write(dac.level ^ 0xff);
    dac.t += 10;
    if (dac.t > maxCycles) return dac.finish(true);
  }
  return dac.finish(false);
}
