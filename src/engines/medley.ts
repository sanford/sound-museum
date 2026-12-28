import { explainMedley } from '../analysis/parts.ts';
import { chain, type Step } from './chain.ts';
import type { Engine } from './types.ts';

/** A tune: which part to start, and how many video frames until the next one. */
export type Tune = [part: string, frames: number][];
export interface MedleyParams { speed: number }

/** A few sounds played in a set order, like a tune with a whole sound for each note. The last one plays to its end. */
export function medley(parts: Record<string, Pick<Step, 'engine' | 'params'>>, tune: Tune): Engine<MedleyParams> {
  const steps: Step[] = tune.map(([part]) => ({ label: part, ...parts[part] }));
  const all = chain(steps);
  const functionName = (part: string) => `play${part.replace(/(^| )(.)/g, (_, _space, c: string) => c.toUpperCase())}`;
  const player: Engine<MedleyParams> = {
    sliders: [{ key: 'speed', label: 'Speed', hint: 'Percent of the original. The sounds keep their pitch', min: 25, max: 400 }],
    render(p, maxCycles, clock, level) {
      const frames = Object.fromEntries(tune.map(([, n], i) => [`frames${i + 1}`, (n * 100) / p.speed]));
      return all.render({ ...frames, seed: 0 }, maxCycles, clock, level);
    },
    recipe(p) {
      const functions = Object.entries(parts).map(([part, { engine, params }]) => {
        const code = engine.recipe(params as never).code.trimEnd().replace(/slider\('[^']*', (-?[\d.]+)[^)]*\)/g, '$1').replace(/^(?=.)/gm, '  ');
        return `function ${functionName(part)}() {\n${code}\n}`;
      });
      const [last] = tune.at(-1)!;
      return {
        name: 'Original algorithm',
        code: `${functions.join('\n\n')}

// Which sound to start, and how many video frames until the next
const tune = [
${tune.slice(0, -1).map(([part, n]) => `  [${functionName(part)}, ${n}],`).join('\n')}
]
const speed = slider('Speed', ${p.speed}, 25, 400)
for (const [play, frames] of tune) cut(frames * 100 / speed, play)
${functionName(last)}()
`,
      };
    },
    explain: (p, clock) => explainMedley(parts, tune, (max, c) => player.render(p, max, c), clock),
  };
  return player;
}
