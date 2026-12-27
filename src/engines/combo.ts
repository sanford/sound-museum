import { Dac, FRAMES_PER_SECOND, ShiftRegister } from './dac.ts';
import { rumble } from './noise.ts';
import type { DacStream, Engine, SliderDef } from './types.ts';
import { hitThenBlastRecipe } from '../recipes/templates.ts';

/** The explosion that follows a hit, and how long the hit plays before it. */
export interface BlastParams {
  hitFrames: number;
  blastSpeed: number;
  segment: number;
  slowShift: number;
  seed: number;
}

const BLAST_SLIDERS: SliderDef<BlastParams>[] = [
  { key: 'hitFrames', label: 'Hit length', hint: 'Video frames before the explosion cuts in', min: 1, max: 60 },
  { key: 'blastSpeed', label: 'Explosion speed', hint: 'Slower sounds duller and deeper', min: 1, max: 255 },
  { key: 'segment', label: 'Slow-down interval', hint: 'Longer makes the explosion last longer', min: 50, max: 4000 },
  { key: 'slowShift', label: 'Slow-down amount', hint: 'Fraction of the speed lost each time', min: 1, max: 6, format: (v) => `1/${2 ** v}` },
  { key: 'seed', label: 'Random seed', hint: 'A different explosion each time', min: 1, max: 65535 },
];

/** Play any sound for a few video frames, then cut to an explosion. */
export function hitThenBlast<P extends object>(hit: Engine<P>): Engine<P & BlastParams> {
  return {
    sliders: [...hit.sliders, ...BLAST_SLIDERS] as SliderDef<P & BlastParams>[],
    render(p, maxCycles, clock): DacStream {
      const end = Math.min(maxCycles, (p.hitFrames * clock) / FRAMES_PER_SECOND);
      const first = hit.render(p, end, clock);
      const dac = new Dac();
      dac.until = end;
      first.times.forEach((t, i) => { dac.t = t; dac.write(first.values[i]); });
      dac.t = end;
      dac.until = maxCycles;
      if (dac.t >= maxCycles) return dac.finish(true);
      // The explosion starts from wherever the hit left the output.
      dac.level = Math.round(dac.level);
      return dac.finish(!rumble(dac, new ShiftRegister(p.seed),
        { speed: p.blastSpeed, randomSpeed: 1, slows: 1, segment: p.segment, slowShift: p.slowShift }, maxCycles));
    },
    recipe: (p) => hitThenBlastRecipe(hit.recipe(p).code, p),
  };
}
