import type { FlapParams, FlutterParams } from '../engines/flutter.ts';
import type { ScreechParams, SkidParams } from '../engines/walsh.ts';
import { original, slider, type Recipe } from './templates.ts';

// Recipes for the sounds Williams added for Joust.

const ABOUT_WALSH = `// The wave is a sum of eight Walsh functions: patterns of ups and downs that
// add together to make any shape, as sine waves do. Two lists run at the same
// time. One bends the pitch, and the other reshapes the wave between samples.`;

export function screechRecipe(p: ScreechParams): Recipe {
  return original(`${ABOUT_WALSH}
const strength = ${slider('Swell step', p.strength, 1, 16)}
const passes = ${slider('Passes', p.passes, 1, 16)}
const depth = ${slider('Shake depth', p.depth, 0, 12)}
const shake = [bend(depth), bend(-depth), bend(-depth), bend(depth)]

// Every function swells at once...
const swell = mix([1, 1, 1, 1, 1, 1, 1, 1].map(n => n * strength), passes)
// ...then they fade in turn, the brightest first
const fades = []
repeat(10, n => {
  const changes = [0, 0, 0, 0, 0, 0, 0, 0]
  if (n > 0 && n < 9) changes[n - 1] = -strength
  if (n < 8) changes[n] = -strength
  fades.push(mix(changes, passes))
})

walsh({
  delay: ${slider('Starting delay', p.delay, 25, 120)},
  pitch: [
${p.rise ? `    slide(-512), stay(${slider('Opening sweep', p.rise, 1, 40)}),
    slide(0), stay(${slider('Hold', p.hold, 0, 126)}),
` : '    jump(),\n'}    slide(${slider('Fall', p.fall, 0, 255)}), loop(${slider('Shakes', p.shakes, 0, 60)}, shake),
    slide(${slider('Second fall', p.fall2, 0, 255)}), loop(${slider('Last shakes', p.shakes2, 0, 60)}, shake),
  ],
  shape: [swell, swell, ...fades],
  again: true, // start the shape over when it ends
})
`);
}

export function skidRecipe(p: SkidParams): Recipe {
  return original(`${ABOUT_WALSH}
const depth = ${slider('Shake depth', p.depth, 0, 12)}

// A nervous little squeak, sliding a bit further each time
const stutter = [
  slideBy(2),
  stay(1), bend(-2), stay(1), bend(2), stay(1), bend(-2), stay(1), bend(2), stay(1), bend(-2),
  stay(1), bend(6), stay(2),
  slideBy(-256), stay(4), slideBy(256), bend(2),
]
const shake = [bend(depth), stay(0), bend(-depth), stay(1)]

walsh({
  delay: ${slider('Starting delay', p.delay, 25, 120)},
  pitch: [
${p.drift ? `    slide(${slider('Drift', p.drift, 1, 64)}),\n` : ''}    loop(${slider('Stutters', p.stutters, 1, 16)}, stutter),
${p.drift ? '    jump(),\n' : ''}    slide(-${slider('Rise', p.rise, 0, 128)}),
    loop(${slider('Shakes', p.shakes, 1, 60)}, shake),
  ],
  // Just two of the eight functions, counting from 0
  shape: [
    strength(5, ${slider('Sixth function', p.sixth, 0, 127)}),
    strength(4, ${slider('Fifth function', p.fifth, 0, 127)}),
  ],
})
`);
}

const FLUTTER = `// The waits are in ticks of the sound CPU, 895 to a millisecond, and match the original program.
function flutter({ delay, delayStep, level, levelStep, count }) {
  let out = 0
  let pause = delay
  while (level > 0 && level < 256 && levelStep) {
    repeat(count, () => {
      wait(10 + 48 * pause)
      put(out, 130)
      out = bit() ? level : 0
      if (out) wait(3)
      pause = delay
    })
    // Change the volume and the speed, then go again
    level += levelStep
    wait(delayStep > 0 ? 28 : delayStep < 0 ? 34 : 14)
    if (delayStep > 0) pause = delay
    delay = max(1, delay + delayStep)
    if (delayStep <= 0) pause = delay
  }
}
`;

const part = (p: FlutterParams, name = '') => `flutter({
  delay: ${slider(`${name}${name ? 'delay' : 'Starting delay'}`, p.delay, 1, 128)},
  delayStep: ${slider(`${name}${name ? 'delay change' : 'Delay change'}`, p.delayStep, -1, 1)},
  level: ${slider(`${name}${name ? 'level' : 'Starting level'}`, p.level, 8, 248)},
  levelStep: ${slider(`${name}${name ? 'level change' : 'Level change'}`, p.levelStep, -64, 64)},
  count: ${slider(`${name}${name ? 'samples' : 'Samples per step'}`, p.count, 1, 64)},
})
`;

export function flutterRecipe(p: FlutterParams): Recipe {
  return original(`// Random clicks that ${p.levelStep > 0 ? 'swell until the level runs off the top' : 'fade away'}
${FLUTTER}
seed(${slider('Random seed', p.seed, 1, 65535)})
${part(p)}`);
}

export function flapRecipe(p: FlapParams): Recipe {
  return original(`// Random clicks that swell and speed up, then fade away
${FLUTTER}
// The original starts both halves from the same random numbers
const start = ${slider('Random seed', p.seed, 1, 65535)}
seed(start)
${part(p, 'Swell ')}wait(113)
seed(start)
${part({ delay: p.delay2, delayStep: p.delayStep2, level: p.level2, levelStep: p.levelStep2, count: p.count2, seed: p.seed }, 'Fade ')}`);
}
