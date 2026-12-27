import { explainChain } from '../analysis/parts.ts';
import { Dac, FRAMES_PER_SECOND } from './dac.ts';
import type { DacStream, Engine, SliderDef } from './types.ts';

/** One sound in a chain, started `repeats` times. */
export interface Step {
  /** What the sound is, for its length control and the recipe. */
  label: string;
  engine: Engine<never>;
  params: object;
  repeats?: number;
  /** The longest its length control goes, in video frames. */
  most?: number;
}

/** `frames1`, `frames2` and so on: video frames before each step is cut off. `seed` is shared by every step that uses random numbers. */
export type ChainParams = Record<string, number>;

const settings = (step: Step, p: ChainParams) => ('seed' in step.params ? { ...step.params, seed: p.seed } : step.params) as never;

/** Several sounds one after another, each cutting off the last. The final one plays to its end unless `finish` is false. */
export function chain(steps: Step[], finish = true): Engine<ChainParams> {
  const isLast = (i: number) => i === steps.length - 1;
  /** A sound that only plays once, to its end, has no length to set. */
  const timed = (step: Step, i: number) => !(finish && isLast(i) && (step.repeats ?? 1) === 1);
  const seeded = steps.some((s) => 'seed' in s.params);
  const player: Engine<ChainParams> = {
    sliders: [
      ...steps.flatMap((s, i): SliderDef<ChainParams>[] => (timed(s, i) ? [{
        key: `frames${i + 1}`, label: `${s.label} length`, hint: 'Video frames before it is cut off', min: 1, max: s.most ?? 60,
      }] : [])),
      ...(seeded ? [{ key: 'seed', label: 'Random seed', hint: 'Different noise each time', min: 1, max: 65535 }] : []),
    ],

    render(p, maxCycles, clock): DacStream {
      const dac = new Dac();
      let start = 0;
      for (const [i, step] of steps.entries()) {
        const repeats = step.repeats ?? 1;
        for (let n = 0; n < repeats; n++) {
          const playsOut = finish && isLast(i) && n === repeats - 1;
          const from = dac.t;
          const end = playsOut ? maxCycles : Math.min(start + (p[`frames${i + 1}`] * clock) / FRAMES_PER_SECOND, maxCycles);
          const one = step.engine.render(settings(step, p), end - from, clock, dac.level);
          dac.until = end;
          one.times.forEach((t, k) => {
            dac.t = from + t;
            dac.write(one.values[k]);
          });
          dac.t = playsOut ? from + one.length : end;
          start = end;
          if (playsOut) return dac.finish(one.truncated);
          if (start >= maxCycles) return dac.finish(true);
        }
      }
      return dac.finish(false);
    },

    recipe(p) {
      const parts = steps.map((step, i) => {
        // Settings inside each part are plain numbers, which leaves sliders for the timing.
        const code = step.engine.recipe(settings(step, p)).code.trimEnd().replace(/slider\('[^']*', (-?[\d.]+)[^)]*\)/g, '$1').replace(/^(?=.)/gm, '  ');
        const name = `play${step.label.replace(/(^| )(.)/g, (_, _space, c: string) => c.toUpperCase())}`;
        const repeats = step.repeats ?? 1;
        const frames = p[`frames${i + 1}`];
        const cut = timed(step, i) ? `cut(slider('${step.label} length', ${frames}, 1, ${Math.max(step.most ?? 60, frames)}), ${name})` : '';
        const play = finish && isLast(i)
          ? `${repeats > 1 ? `${repeats > 2 ? `repeat(${repeats - 1}, () => ${cut})` : cut}\n` : ''}${name}()`
          : repeats > 1 ? `repeat(${repeats}, () => ${cut})` : cut;
        return { define: `function ${name}() {\n${code}\n}`, play };
      });
      return {
        name: 'Original recipe',
        code: `${parts.map((x) => x.define).join('\n\n')}\n\n// Play each for a few video frames, then cut to the next\n${parts.map((x) => x.play).join('\n')}\n`,
      };
    },

    explain: (p, clock) => explainChain(steps, p, clock, finish, (step) => settings(step, p), (max, c) => player.render(p, max, c)),
  };
  return player;
}
