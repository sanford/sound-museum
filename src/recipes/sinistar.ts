import type { DroneParams, OrganParams, StaticParams } from '../engines/sinistar.ts';
import { FANFARE_SHAPES, type BellowParams, type FanfareParams } from '../engines/walsh.ts';
import { machine } from './joust.ts';
import { original, slider, TICKS, type Recipe } from './templates.ts';

// Recipes for the sounds Williams added for Sinistar.

export function organRecipe(p: OrganParams): Recipe {
  const note = (n: 1 | 2 | 3) => `note(${slider(`Note ${n} delay`, p[`delay${n}`], 2, 120)}, ${slider(`Note ${n} length`, p[`count${n}`], 1, 12000)})`;
  return original(`// Count up, and listen to the number in binary. Its last bit flips on every sample, the
// next bit half as often, and so on: each bit is a square wave an octave below the last.
// This number says which bits to add together. 3 is the last two.
const voices = ${slider('Voices', p.voices, 1, 127)}
let counter = 0

${TICKS}
function note(delay, samples) {
  // First the original writes the pause into memory, as a tiny program
  wait(102 + (delay % 2 ? 35 + 15 * (delay - 3) : 6 + 15 * delay))
  for (let i = 1; i <= samples; i++) {
    counter = wrap(counter + 1)
    let on = 0
    for (let b = 0; b < 7; b++) on += ((counter & voices) >> b) & 1
    wait(58)
    put(wrap(on * 32), i < samples ? 14 + delay : 8)
  }
}

${note(1)}
${note(2)}
${note(3)}
`);
}

export function droneRecipe(p: DroneParams): Recipe {
  return original(`// Flip between a level and its opposite. The level creeps up to the middle,
// where the two almost meet, then back down, so the hum breathes.
const delay = ${slider('Delay', p.delay, 1, 256)}
const low = ${slider('Loudest level', p.low, 0, 126)}
const high = max(low + 1, ${slider('Quietest level', p.high, 1, 127)})
const seconds = ${slider('Seconds', p.hold / 10, 0.1, 30, 0.1)}

${TICKS}
const half = 9 + 122 * delay
let level = low
let step = 1
cut(seconds * 60.096, () => {
  put(level, half)
  for (;;) {
    put(255 - level, half)
    put(level, 6)
    level += step
    put(level, level === low ? 14 : 10)
    if (level === low || level === high) step = -step
    wait(half)
  }
})
`);
}

export function staticRecipe(p: StaticParams): Recipe {
  return original(`// Sixteen bits shuffle along by one, and the new bit at the top comes from comparing
// two of the old ones. Six of the bits make a random number from 0 to 63.
let random = ${slider('Random seed', p.seed, 1, 65535)}
function roll() {
  const mix = (random & 255) ^ ((random & 255) >> 1)
  random = (((mix >> 1) & 1) << 15) | (random >> 1)
  wait(37)
  return mix >> 2
}

// Each burst flips between a level and its opposite, waiting a random time before every flip.
// The farther a level is from 127, the louder the burst.
const levels = [${p.pattern.join(', ')}]
const flips = ${slider('Flips', p.flips, 1, 255)}

${TICKS}
levels.forEach((level, n) => {
  put(level, 3)
  for (let i = 0; i < flips; i++) {
    for (let left = roll() || 256; left > 0; left--) {
      roll()
      roll()
      roll()
      wait(34)
    }
    roll()
    wait(12)
    level = 255 - level
    put(level, 8)
  }
  wait(${p.rounds ? 'n % 3 === 2 ? 36 : 31' : '21'})
})
`);
}

/** Steps that reshape the wave, for the two sounds made by the Walsh machine. */
const SHAPING = `// Move the whole wave up or down
let height = 0
function* lift(to) {
  yield* pause(2)
  quick += 4
  yield* pause(4)
  for (let i = 0; i < 16; i++) {
    wave[i] = wrap(wave[i] + to - height)
    yield
    if (i === 7 || i === 15) yield
  }
  height = to
}
function* setTo(f, n) {
  yield* pause(4)
  yield* add(f, n - amount[f])
}

// Add a list of changes to the functions, a number of times
let last = [0, 0, 0, 0, 0, 0, 0, 0]
const reading = list => list.some(x => x) ? 5 + list.lastIndexOf(true) + list.filter(x => x).length : 0
function* mix(changes, passes, listed) {
  // Reading the changes takes time. Clearing the old list first can be quicker.
  const changed = reading(changes.map((n, f) => n !== last[f] || f === listed))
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
`;

const patterns = FANFARE_SHAPES.map((bits) => Array.from({ length: 16 }, (_, i) => (bits & (0x8000 >> i) ? '-' : '+')).join(''));
const MACHINE = machine('// Sinistar’s eight functions, each 16 samples long. Not all of them are Walsh functions', patterns, true);

export function fanfareRecipe(p: FanfareParams): Recipe {
  return original(`// The wave is a sum of patterns of ups and downs, which add together to make a shape
// as sine waves do. Two jobs run at the same time. One bends the pitch, and the
// other reshapes the wave between samples.
const start = ${slider('Delay', p.delay, 25, 200)}
const waver = ${slider('Waver', p.waver, 0, 1024)}
const width = ${slider('Waver width', p.width, 1, 32)}
const wavers = ${slider('Wavers', p.wavers, 2, 100)}
const strength = ${slider('Third function', p.strength, 0, 127)}
const rounds = ${slider('Rounds', p.rounds, 0, 60)}

${TICKS}
${MACHINE}
// ---- The tune itself. The pitch slides away and back, over and over
function* there() {
  yield* slideTo(waver)
  yield* stay(width - 1)
  yield* slideTo(-waver)
  yield* stay(width - 1)
}
function* pitch() {
  yield* loop(ceil(wavers / 2), there)
  yield* loop(floor(wavers / 2), there)
}

${SHAPING}function* rest(n) {
  yield
  for (const until = cycles + n; cycles < until;) yield
}
function* churn(times) {
  yield* pause(5)
  for (let n = 0; n < times; n++) {
    yield* mix([0, 0, 1, 0, 0, 0, 0, 0], 4, 1)
    yield* mix([0, -1, 1, 0, 0, 0, 0, 0], 3)
    yield* mix([0, -1, -1, 0, 0, 0, 0, 0], 1)
    yield* pause(4)
  }
}
function* shape() {
  // A soft start...
  yield* lift(0)
  yield* setTo(2, 5)
  yield* rest(5)
  // ...then the full note, which never stops changing
  yield* lift(128)
  yield* setTo(2, strength)
  yield* churn(ceil(rounds / 2))
  if (rounds > 1) yield* churn(floor(rounds / 2))
  for (;;) yield
}

delay = start
play(pitch(), shape())
`);
}

export function bellowRecipe(p: BellowParams): Recipe {
  return original(`// The wave is a sum of patterns of ups and downs, which add together to make a shape
// as sine waves do. Two jobs run at the same time. One bends the pitch, and the
// other reshapes the wave between samples.
const start = ${slider('Starting delay', p.delay, 25, 250)}
const slideRate = ${slider('Slide', p.slide, 0, 1024)}
const width = ${slider('Slide length', p.width, 1, 60)}
const heave = ${slider('Heave', p.heave, 0, 32)}
const passes = ${slider('Passes', p.passes, 1, 16)}
const buzz = ${slider('Buzz', p.buzz, 0, 127)}

${TICKS}
${MACHINE}
// ---- The scream itself. The pitch climbs, then falls back
function* pitch() {
  yield* slideTo(-slideRate)
  yield* stay(width - 1)
  yield* slideTo(slideRate)
  yield* stay(width - 1)
}

${SHAPING}
function* shape() {
  // Build a rough wave out of five functions...
  yield* lift(128)
  yield* setTo(0, 136)
  yield* setTo(2, 16)
  yield* setTo(1, 8)
  yield* setTo(3, buzz)
  yield* setTo(4, 32)
  yield* setTo(4, 5)
  // ...then heave all of it down and up. Going past the edge wraps around, which makes it rasp
  for (;;) {
    yield* mix([-heave, 0, 0, 0, 0, 0, 0, 0], passes)
    yield* mix([heave, 0, 0, 0, 0, 0, 0, 0], passes)
    yield* pause(3)
  }
}

delay = start
play(pitch(), shape())
`);
}
