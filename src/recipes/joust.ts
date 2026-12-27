import type { FlapParams, FlutterParams } from '../engines/flutter.ts';
import type { ScreechParams, SkidParams } from '../engines/walsh.ts';
import { original, randomBits, slider, TICKS, type Recipe } from './templates.ts';

// Recipes for the sounds Williams added for Joust.

const ABOUT_WALSH = `// The wave is a sum of eight Walsh functions: patterns of ups and downs that add
// together to make any shape, as sine waves do. Two jobs run at the same time.
// One bends the pitch, and the other reshapes the wave between samples.`;

/**
 * The whole of Tim Murphy's sound machine. The recipe adds a pitch and a shape, then calls `play`.
 * With `counting`, it also keeps count of the cycles and lets a shape step finish a little early.
 */
export const machine = (about: string, patterns: string[], counting = false) => `${about}
const patterns = [
${[0, 4].map((n) => `  ${patterns.slice(n, n + 4).map((x) => `'${x}'`).join(', ')},`).join('\n')}
]
const amount = [0, 0, 0, 0, 0, 0, 0, 0] // how much of each function is in the wave
const wave = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] // their sum, which is what you hear

// ---- The pitch. Each step takes one cycle of the wave.
let delay = 0 // the wait between samples
let slide = 0 // added to the delay every cycle, in 1/256ths
const bend = function* (n) { delay += n; yield 'bend' }
const slideTo = function* (n) { slide = n; yield 'slide' }
const stay = function* (cycles) {
  yield 'startStay'
  for (let i = 0; i < cycles; i++) yield 'stay'
}
const loop = function* (times, steps) {
  if (times < 1) return
  yield 'loop'
  for (let i = 1; i <= times; i++) {
    yield* steps()
    yield i < times ? 'again' : 'leave'
  }
}

// ---- The shape. Each \`yield\` is a small piece of work, done when there is time to spare.
const pause = function* (n) { for (let i = 0; i < n; i++) yield }
const add = function* (f, n) {
  yield* pause(2)
  amount[f] += n
  for (let i = 0; i < 16; i++) {
    wave[i] = wrap(wave[i] + (patterns[f][i] === '+' ? n : -n))
    yield
    if (i === 7 || i === 15) yield
  }
}

// ---- The player. The pitch and the shape take their turns inside the wait between samples.
${counting ? 'let cycles = 0 // cycles of the wave so far\nlet quick = 0 // ticks saved by a step that finishes early\n' : ''}// These are the counts each kind of pitch step uses up, for the first few samples of its cycle.
const busy = {
  opening: [3], stay: [9, 8], startStay: [9, 6, 9], bend: [9, 6, 13, 10], slide: [9, 6, 13, 12],
  loop: [9, 6, 13, 12, 10], jump: [9, 6, 13, 10], again: [9, 6, 7, 9, 10], leave: [9, 6, 7, 10],
}
function play(pitch, shape) {
  let place = 0
  let count = 0
${counting ? '  cycles = 0\n' : ''}  let early = 0 // time owed to the next wait
  let extra = 0
  let extraStep = 0
  function sample(used) {
    let spare = count - used
    for (; spare > 20; spare -= 13) shape.next()
    extra += extraStep
    const left = spare - 9
    wait(6 * (count - left + max(1, left + floor(extra / 256))) + early${counting ? ' - quick' : ''})
    early = 0${counting ? '\n    quick = 0' : ''}
    extra = wrap(extra)
    place = (place + 1) % 16
    put(wave[place])
  }
  function cycle(step) {
    for (let i = 0; i < 16; i++) {
      if (i === 3) {
        extraStep = wrap(slide)
        early = step === 'slide' ? -1 : step === 'loop' ? 4 : 0
      }
      sample(busy[step][i] ?? 2)
${counting ? '      if (i === 0) cycles++\n' : ''}    }
  }
  count = max(25, floor(delay))
  cycle('opening')
  for (;;) {
    delay += slide / 256
    count = max(25, floor(delay))
    const step = pitch.next()
    if (step.done) break
    cycle(step.value)
  }
  sample(9)
  sample(6)
}
`;

const MACHINE = machine('// The eight Walsh functions, each 16 samples long, from the brightest to the deepest', [
  '+-+-+-+-+-+-+-+-', '-+-+-+-++-+-+-+-', '+-+--+-++-+--+-+', '-++-+--++--+-++-',
  '+--++--++--++--+', '--++--++++--++--', '++----++++----++', '++++--------++++',
]);

export function screechRecipe(p: ScreechParams): Recipe {
  return original(`${ABOUT_WALSH}
const strength = ${slider('Swell step', p.strength, 1, 16)}
const passes = ${slider('Passes', p.passes, 1, 16)}
const depth = ${slider('Shake depth', p.depth, 0, 12)}
const start = ${slider('Starting delay', p.delay, 25, 120)}

${TICKS}
${MACHINE}
// ---- The scream itself
function* shake() {
  yield* bend(depth)
  yield* bend(-depth)
  yield* bend(-depth)
  yield* bend(depth)
}
function* pitch() {
${p.rise ? `  yield* slideTo(-512) // sweep up
  yield* stay(${slider('Opening sweep', p.rise, 1, 40)})
  yield* slideTo(0)
  yield* stay(${slider('Hold', p.hold, 0, 126)})
` : "  yield 'jump'\n"}  yield* slideTo(${slider('Fall', p.fall, 0, 255)}) // fall and shake
  yield* loop(${slider('Shakes', p.shakes, 0, 60)}, shake)
  yield* slideTo(${slider('Second fall', p.fall2, 0, 255)})
  yield* loop(${slider('Last shakes', p.shakes2, 0, 60)}, shake)
}

// Add a list of changes to the eight functions, a number of times
let last = [0, 0, 0, 0, 0, 0, 0, 0]
const reading = list => list.some(x => x) ? 5 + list.lastIndexOf(true) + list.filter(x => x).length : 0
function* mix(changes) {
  // Reading the changes takes time. Clearing the old list first can be quicker.
  const changed = reading(changes.map((n, f) => n !== last[f]))
  const afresh = reading(changes.map(n => n !== 0))
  yield* pause((afresh ? min(changed, 3 + afresh) : changed) + 3)
  last = changes
  for (let n = 0; n < passes; n++) {
    yield
    for (let f = 0; f < 8; f++) {
      yield
      if (changes[f]) yield* add(f, changes[f])
    }
    yield
  }
}
function* shape() {
  for (;;) {
    // Every function swells at once...
    yield* mix(patterns.map(() => strength))
    yield* mix(patterns.map(() => strength))
    // ...then they fade in turn, the brightest first
    for (let n = 0; n < 10; n++) yield* mix(patterns.map((_, f) => f === n || f === n - 1 ? -strength : 0))
    yield* pause(3)
  }
}

delay = start
play(pitch(), shape())
`);
}

export function skidRecipe(p: SkidParams): Recipe {
  return original(`${ABOUT_WALSH}
const depth = ${slider('Shake depth', p.depth, 0, 12)}
const start = ${slider('Starting delay', p.delay, 25, 120)}

${TICKS}
${MACHINE}
// ---- The skid itself. A nervous little squeak, sliding a bit further each time...
function* stutter() {
  yield* slideTo(slide + 2)
  for (const n of [-2, 2, -2, 2, -2]) {
    yield* stay(1)
    yield* bend(n)
  }
  yield* stay(1)
  yield* bend(6)
  yield* stay(2)
  yield* slideTo(slide - 256)
  yield* stay(4)
  yield* slideTo(slide + 256)
  yield* bend(2)
}
// ...then a shaky climb
function* shake() {
  yield* bend(depth)
  yield* stay(0)
  yield* bend(-depth)
  yield* stay(1)
}
function* pitch() {
${p.drift ? `  yield* slideTo(${slider('Drift', p.drift, 1, 64)})\n` : ''}  yield* loop(${slider('Stutters', p.stutters, 1, 16)}, stutter)
${p.drift ? "  yield 'jump'\n" : ''}  yield* slideTo(-${slider('Rise', p.rise, 0, 128)})
  yield* loop(${slider('Shakes', p.shakes, 1, 60)}, shake)
}

// Just two of the eight functions, counting from 0
function* shape() {
  yield* pause(4)
  yield* add(5, ${slider('Sixth function', p.sixth, 0, 127)})
  yield* pause(4)
  yield* add(4, ${slider('Fifth function', p.fifth, 0, 127)})
  for (;;) yield
}

delay = start
play(pitch(), shape())
`);
}

const FLUTTER = `${TICKS}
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
${randomBits(p.seed)}

${FLUTTER}
${part(p)}`);
}

export function flapRecipe(p: FlapParams): Recipe {
  return original(`// Random clicks that swell and speed up, then fade away
${randomBits(p.seed)}
const start = random

${FLUTTER}
${part(p, 'Swell ')}wait(113)
random = start // the original starts both halves from the same random numbers
${part({ delay: p.delay2, delayStep: p.delayStep2, level: p.level2, levelStep: p.levelStep2, count: p.count2, seed: p.seed }, 'Fade ')}`);
}
