import { SPEECH, type ChatterParams, type YellParams } from '../engines/voicebox.ts';
import { original, slider, type Recipe } from './templates.ts';

// Recipes for Q*bert's voices. They show the whole voice, and not only the program's part.

const ROWS = SPEECH.map(([name, as, ...numbers]) => `  [${numbers.join(', ')}], // ${name}, ${as === 'silence' ? 'silence' : `as in ${as}`}`).join('\n');
const SOUNDS = `// The 64 speech sounds: milliseconds, buzz, hiss, three pitches where the mouth rings,
// where the hiss rings, and how much is silent first. The chip's maker published the
// lengths. The other numbers are ours, and not the chip's own.
const sounds = [
${ROWS}
]`;
const VOICE = `// Something that rings at one pitch, as the air in your mouth does
function ringer() {
  let a = 0, b = 0, c = 0, last = 0, before = 0
  return {
    tune(hz, wide) {
      c = -Math.exp(-2 * PI * wide / 20000)
      b = 2 * Math.exp(-PI * wide / 20000) * cos(2 * PI * hz / 20000)
      a = 1 - b - c
    },
    ring(x) {
      const y = a * x + b * last + c * before
      before = last
      last = y
      return y
    },
  }
}
const mouth = [ringer(), ringer(), ringer(), ringer()]
let buzz = 0, hiss = 0, low = 500, middle = 1500, high = 2500, hissAt = 1500
let place = 0, count = 0, coin = 1

function say(sound, pitch) {
  const [ms, wantBuzz, wantHiss, wantLow, wantMiddle, wantHigh, wantHissAt, silent] = sounds[sound]
  const long = ms * 20 // the chip takes 20,000 steps a second at its normal speed
  for (let i = 0; i < long; i++) {
    // Slide a little closer to the new sound. That's what joins them into speech.
    if (count++ % 16 === 0) {
      const on = i >= long * silent ? 1 : 0
      buzz += (wantBuzz * on - buzz) / 8
      hiss += (wantHiss * on - hiss) / 4
      low += (wantLow - low) / 24
      middle += (wantMiddle - middle) / 24
      high += (wantHigh - high) / 24
      hissAt += (wantHissAt - hissAt) / 4
      mouth[0].tune(low, 80)
      mouth[1].tune(middle, 110)
      mouth[2].tune(high, 170)
      mouth[3].tune(hissAt, 1200)
    }
    // The buzz: a puff of air, then a rest
    const gap = 226 - 32 * pitch
    place = place + 1 >= gap ? 0 : place + 1
    const air = buzz * ((place < 64 ? 1 - place / 64 : 0) - 32 / gap)
    // The hiss: coin flips
    coin = ((coin << 1) | (((coin >> 14) ^ (coin >> 13)) & 1)) & 32767
    const noise = hiss * (coin & 1 ? 1 : -1) * 1500 / hissAt
    // Send both through the mouth
    const voice = mouth[2].ring(mouth[1].ring(mouth[0].ring(air)))
    analog(128 + (voice * 44 + mouth[3].ring(noise) * 35), step())
  }
}`;
const STEPS = `// Steps a second for a speed from 64 to 255. Nobody has measured the real board, as far as
// we know, so this is the MAME emulator's guess.
const stepsFor = (speed) => (950000 + (max(64, speed) - 160) * 5500) / 36`;

export const chatterRecipe = (p: ChatterParams): Recipe => original(`// Q*bert's program picks speech sounds at random. The voice chip says them.
const howMany = ${slider('Speech sounds', p.sounds, 2, 40)}
const speed = ${slider('Chip speed', p.speed, 64, 255)}

// Random numbers. Twenty-four bits shuffle along by one, and the new bit at the top
// comes from comparing two of the old ones.
let bits = ${slider('Random seed', p.seed, 1, 65535)} * 257
function random8() {
  const top = ((bits >> 5) ^ bits) & 1
  bits = (top << 23) | (bits >> 1)
  return bits & 255
}

${STEPS}
const tick = SECOND / stepsFor(speed)
const step = () => tick

${SOUNDS}

${VOICE}

say(1, 3) // the program always starts with this one
repeat(howMany - 1, i) {
  const n = random8()
  say(63 - (n & 63), n >> 6) // six bits pick the sound, and two pick the pitch
}
say(63, 3) // stop
`);

export const yellRecipe = (p: YellParams): Recipe => original(`// One vowel, over and over. The program speeds the voice chip up, then slows it right down.
let speed = ${slider('Starting speed', p.start, 64, 250)}
const rise = ${slider('Rise', p.rise, 1, 60)}
const sink = ${slider('Sink', p.sink, 1, 40)}
const end = ${slider('Last speed', p.end, 10, 200)}

${STEPS}
let up = true, over = false
function step() {
  const ticks = SECOND / stepsFor(speed)
  speed += ((up ? rise : -sink) / 256) * (ticks / 102) // the program's loop takes 102 ticks
  if (up && speed >= 255) { speed = 255; up = false }
  if (!up && speed < end) over = true
  return over ? 0 : ticks
}

${SOUNDS}

${VOICE.replace('* 35), step())', '* 35), step())\n    if (over) return')}

while (!over) { say(53, 3) }
`);
