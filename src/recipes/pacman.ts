import { CHIP_WAVES, type EffectParams, type MunchParams, type WiltParams } from '../engines/pacman.ts';
import { list, original, slider, type Recipe } from './templates.ts';

// Recipes for Pac-Man. The chip in the machine reads the wave by itself, so `frame` here is the chip and the rest is the program.

const WAVE = (wave: number[]) => `// One wave: 32 steps, each a level from 0 to 15
${list('wave', wave)}`;
const CHIP = (wave = '', name = 'wave') => `// The sound chip. It moves along the wave 96,000 times a second. The place is a big
// number, so that it can move by a tiny part of a step. A frame of the picture is 1,584 moves.
const tick = SECOND / 96000
let place = 0
function frame(${wave}move, loud) {
  for (let i = 0; i < 1584; i++) {
    place = (place + move) & 1048575 // start over at the end
    put(128 + (${name}[place >> 15] - 8) * loud, tick)
  }
}`;

export function effectRecipe(p: EffectParams): Recipe {
  const again = p.slides > 1, moves = p.step !== 0, back = `start = (start + climb) & 255
      pitch = start${p.louder ? '\n      loud = max(0, min(15, loud + louder))' : ''}`;
  return original(`// ${moves ? 'Every frame, add a little to the pitch, so the note slides.' : 'Play one note.'}${again ? (p.turn ? ' Then turn around and slide back.' : moves ? ' Then jump back and do it again.' : ' Then play it again.') : ''}
${WAVE(p.wave)}
let start = ${slider('Pitch', p.pitch, 0, 255)}
const octave = ${slider('Octave', p.octave, 4, 11)}
const step = ${slider('Step', p.step, -20, 20)}
const frames = ${slider('Slide length', p.frames, 2, 60)}
let slides = ${slider('Slides', p.slides, 1, 40)}
const climb = ${slider('Climb', p.climb, -10, 10)}
let loud = ${slider('Loudness', p.loud, 1, 15)}${p.louder ? `\nconst louder = ${slider('Louder or softer', p.louder, -3, 3)}` : ''}

${CHIP()}

// The program, which runs once for every frame of the picture
let pitch = start
let left = frames${p.turn ? '\nlet way = 1' : ''}${p.fade ? '\nlet now = loud' : ''}
forever {
  left--
  if (left === 0) {
    slides--
    if (slides === 0) break
    left = frames
    ${p.turn ? `way = -way // turn around
    if (way > 0) {
      ${back}
    }` : back.replaceAll('\n      ', '\n    ')}${p.fade ? '\n    now = loud // loud again' : ''}
  }
  pitch = (pitch + ${p.turn ? 'way * ' : ''}step) & 255${p.fade ? '\n  now = max(0, now - 1)' : ''}
  frame(pitch << octave, ${p.fade ? 'now' : 'loud'}) // each octave doubles the pitch
}
put(128)
`);
}

export const munchRecipe = (p: MunchParams): Recipe => original(`// One dot is a quick slide up. The next is a quick slide down. Waka, waka.
${WAVE(p.wave)}
const low = ${slider('Low pitch', p.low, 0, 120)}
const high = ${slider('High pitch', p.high, 0, 255)}
const octave = ${slider('Octave', p.octave, 4, 10)}
const step = ${slider('Step', p.step, 1, 20)}
const frames = ${slider('Bite length', p.frames, 1, 20)}
const rest = ${slider('Rest', p.gap, 0, 30)}
const bites = ${slider('Bites', p.bites, 1, 24)}
const loud = ${slider('Loudness', p.loud, 1, 15)}

${CHIP()}

for (let bite = 0; bite < bites; bite++) {
  if (bite && rest) put(128, rest * 1584 * tick)
  const down = bite % 2 // every other bite
  let pitch = down ? high : low
  repeat(frames) {
    pitch = (pitch + (down ? -step : step)) & 255
    frame(pitch << octave, loud) // each octave doubles the pitch
  }
}
put(128)
`);

export const wiltRecipe = (p: WiltParams): Recipe => original(`// A long wobble. The pitch goes down and up again, and each wobble starts lower and softer.
// Then two quick pops, and Pac-Man is gone.
${WAVE(p.wave)}
${list('smooth', CHIP_WAVES.smooth)}
let start = ${slider('Pitch', p.pitch, 10, 120)}
const frames = ${slider('Wobble length', p.frames, 2, 20)}
const sink = ${slider('Sink', p.sink, 0, 8)}
const softer = ${slider('Softer', p.softer, 0, 3)}
const length = ${slider('Fall length', p.length, 4, 160)}
const pops = ${slider('Pops', p.pops, 0, 8)}
const leap = ${slider('Pop step', p.leap, 1, 6)}

${CHIP('from, ', 'from')}

let pitch = start
let left = frames
let way = -1
let loud = 15
repeat(length) {
  left--
  if (left === 0) {
    left = frames
    way = -way // turn around
    if (way < 0) {
      start = (start - sink) & 255
      pitch = start
      loud = max(0, loud - softer)
    }
  }
  pitch = (pitch + way) & 255
  frame(wave, pitch * 256, loud)
}

for (let pop = 0; pop < pops; pop++) {
  if (pop) put(128, 1584 * tick) // one frame of rest between them
  for (let i = 1; i < 12; i++) frame(smooth, i * leap * 2048, 8)
}
put(128)
`);
