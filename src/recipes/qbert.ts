import type { ChimeParams, HopParams, OctavesParams, PingParams, RideParams, ScrambleParams, SplatParams, SpringParams, SwoopParams, ThwackParams, TwinkleParams, UnwindParams, WhistleParams } from '../engines/qbert.ts';
import { list, original, slider, TICKS, type Recipe } from './templates.ts';

// Recipes for Q*bert. Its waits come from its own program, but the chip runs at the same speed as the Williams one.

const ROUGH = `// One wave of a sine, in 16 steps
const wave = [254, 245, 217, 176, 128, 79, 38, 10, 1, 10, 38, 79, 127, 176, 217, 245]`;
const FINE = `// One wave of a sine, in 256 steps. The second half is the first one upside down.
curve(i) = floor(127.97 + 126.87 * cos(2 * PI * (i - 0.14) / 256))
const wave = []
repeat(256, i) { wave.push(i < 128 ? curve(i) : 255 - curve(i - 128)) }`;
const WALK = `// Where we are on the wave, in 1/256ths of a step. The stride is how far we move each time.
let place = 0`;
const RANDOM = (seed: number) => `// Random numbers. Twenty-four bits shuffle along by one, and the new bit at the top
// comes from comparing two of the old ones.
let bits = ${slider('Random seed', seed, 1, 65535)} * 256
function random8() {
  const top = ((bits >> 5) ^ bits) & 1
  bits = (top << 23) | (bits >> 1)
  return bits & 255
}`;

export const hopRecipe = (p: HopParams): Recipe => original(`// Walk along a wave with a stride that keeps growing, so the pitch climbs. But the
// stride is only allowed certain bits. When it needs any others, they are lost, and it falls back.
${ROUGH}
const size = ${slider('Size', p.size, 3, 12)}
const climb = ${slider('Climb', p.climb, 1, 40)}

${WALK}
let stride = 0
let count = 257

${TICKS}
let left = size * 257
forever {
  count++
  left -= (left >> 11) | 1
  if (left >> 8 === 1) break
  stride = (stride + climb) & ((count >> 8) * 256 + 255) // here is where it falls back
  wait(80 + 7 * (left >> 8)) // the wait shrinks too
  place += stride
  wait(34)
  put(wave[(place >> 8) & 15] >> 1, 3)
}
`);

export const springRecipe = (p: SpringParams): Recipe => original(`// Cut a wave with a straight line. Above the line, push the speaker out. Below it, let go.
// The line sinks, so the gaps get narrower and narrower.
${FINE}
const stride = ${slider('Stride', p.stride, 200, 16000)}
const start = ${slider('Cut', p.start, 1, 15)}
const squeeze = ${slider('Squeeze', p.squeeze, 1, 40)}

${WALK}
let cut = start * 257 // also in 1/256ths

${TICKS}
forever {
  wait(24 + 7 * ((cut >> 8) & 15 || 256)) // the very end is much slower
  cut -= squeeze
  if (cut < 0) break
  place = (place + stride) & 65535
  const out = wave[place >> 8] >= cut >> 8
  wait(out ? 75 : 44)
  put(out ? 127 : 0, 3)
}
`);

export const swoopRecipe = (p: SwoopParams): Recipe => original(`// Walk along a wave. Shrink the stride and the pitch drops. Then let it grow again.
${ROUGH}
const start = ${slider('Starting stride', p.stride, 8, 1000)}
const fall = ${slider('Fall', p.fall, 1, 255)}
const turn = ${slider('Turning point', p.turn, 1, 100)}
const rise = ${slider('Rise', p.rise, 4, 255)}

${WALK}
let stride = start * 256 + (start & 255) // this one is in 1/256ths as well, to change it slowly
function step() {
  place += stride >> 8
  wait(34)
  put(wave[(place >> 8) & 15] >> 1, 3)
}

${TICKS}
forever {
  stride -= fall
  if (stride < turn * 256) break
  wait(stride >= 65536 ? 30 : 36)
  step()
}
wait(37)
forever {
  stride += rise
  if (stride >= 65536) break
  wait(31)
  step()
}
`);

export const pingRecipe = (p: PingParams): Recipe => original(`// Walk along a wave with a stride that grows a little, so the note bends upward.
${ROUGH}
const start = ${slider('Starting stride', p.stride, 1, 1000)}
const end = ${slider('Last stride', p.end, 2, 1023)}
const climb = ${slider('Climb', p.climb, 4, 255)}

${WALK}
let stride = start * 256

${TICKS}
forever {
  stride += climb
  if (stride >> 8 >= end) break
  place += stride >> 8
  wait(72)
  put(wave[(place >> 8) & 15] >> 1, 3)
}
`);

export const thwackRecipe = (p: ThwackParams): Recipe => original(`// Walk along a wave with a big stride that shrinks a little, and stop almost at once.
${FINE}
const start = ${slider('Starting stride', p.stride, 300, 16000)}
const end = ${slider('Last stride', p.end, 1, 15999)}
const fall = ${slider('Fall', p.fall, 20, 4000)}

${WALK}
let stride = start * 256

${TICKS}
forever {
  stride -= fall
  if (stride < end * 256) break
  place = (place + (stride >> 8)) & 65535
  wait(63)
  put(wave[place >> 8], 3)
}
`);

export const scrambleRecipe = (p: ScrambleParams): Recipe => original(`// Pick a random stride and walk along a wave with it for a random time. Do it again, hundreds of times.
// Count down as you go, and let through only the bits that are in the count. That mangles
// the wave in a new way for every note.
${FINE}
const notes = ${slider('Notes', p.notes, 1, 1024)}
const highest = ${slider('Highest bits', p.high, 0, 63)}
${RANDOM(p.seed)}

${WALK}

${TICKS}
for (let n = notes - 1; n >= 0; n--) {
  let left = random8()
  const low = random8()
  const stride = (random8() & highest) * 256 + low
  wait(n < notes - 1 ? 183 : 163)
  do {
    place = (place + stride) & 65535
    wait(33)
    put(wave[place >> 8] & n & 255, 8)
    left = (left - 1) & 255
  } while (left < 128)
}
`);

export const splatRecipe = (p: SplatParams): Recipe => original(`// Flip a coin, and click or don't. Jump around between long waits and short ones by adding the
// same number each time and wrapping around at 256. The longer the wait, the softer the click.
${RANDOM(p.seed)}
const leap = ${slider('Leap', p.leap, 0, 126)} * 2 + 1

${TICKS}
let pause = leap
while (pause !== 255) {
  wait(29)
  for (let level = 255 - pause; level >= 0; level -= pause || 1) {
    const on = random8() & 1
    wait(59)
    put(on ? level : 0, (on ? 23 : 20) + 7 * (pause || 256))
  }
  wait(2)
  pause = wrap(pause + leap)
}
`);

export const whistleRecipe = (p: WhistleParams): Recipe => original(`// Walk along a wave with a stride that shrinks very slowly, so the pitch slides down.
// The bottom of the wave is cut off flat.
${FINE}
const start = ${slider('Starting stride', p.stride, 1000, 16000)}
const fall = ${slider('Fall', p.fall, 0, 150)}
const lowest = ${slider('Floor', p.floor, 0, 250)}
const length = ${slider('Length', p.count, 100, 40000)}

${WALK}
let stride = start * 256 + (start & 255)

${TICKS}
repeat(length, i) {
  stride = max(0, stride - fall)
  place = (place + (stride >> 8)) & 65535
  wait(67)
  put(max(lowest, wave[place >> 8]), i === 2415 ? 42 : 35)
}
`);

export const chimeRecipe = (p: ChimeParams): Recipe => original(`// Push the speaker out for part of each wave and let go for the rest. Fade away, then ring
// again, a bit softer. All the while, the push gets shorter, which makes the sound thinner.
const stride = ${slider('Stride', p.stride, 500, 24000)}
const thin = ${slider('Thinning', p.thin, 0, 100)}
const fade = ${slider('Fade', p.fade, 10, 255)}
const softer = ${slider('Softer', p.softer, 8, 255)}

let place = 0
let edge = 0 // past here the speaker is pushed out
let volume = 65535

${TICKS}
for (let ring = 255; ring >= 0; ring -= softer) {
  forever {
    wait(18)
    volume -= fade
    if (volume < 0) break
    edge = (edge + thin) & 65535
    place = (place + stride) & 65535
    const loud = volume >> 8
    const out = place >> 8 >= edge >> 8
    wait(loud ? (out ? 67 : 68) : 72)
    put((out ? loud : 0) >> 1, 3)
  }
  wait(21)
  volume = max(0, ring - softer) * 256 + (volume & 255)
}
`);

export const rideRecipe = (p: RideParams): Recipe => original(`// Walk along a wave with a growing stride, so the pitch climbs. At the top, drop back and climb
// again. Each climb starts a little higher than the last and goes a little farther.
${FINE}
const climb = ${slider('Climb', p.climb, 40, 1000)}
const lowStep = ${slider('Low step', p.low, 0, 255)}
const highStep = ${slider('High step', p.high, 40, 255)}
const top = ${slider('Top', p.top, 9, 60)}
const fade = ${slider('Fade', p.fade, 0, 250)}

${WALK}
let stride = 127 * 65536
let low = 512
let high = 2048
let volume = 16777215

${TICKS}
forever {
  volume = max(0, volume - fade)
  stride += climb
  wait(55)
  if (stride >> 16 >= high >> 8) {
    high += highStep
    if (high >> 8 >= top) break
    low += lowStep
    stride = (low >> 8) * 65536 + (stride & 65535)
    wait(49)
  } else {
    wait(3)
  }
  place = (place + (stride >> 8)) & 65535
  wait(35)
  put((wave[place >> 8] & (volume >> 16)) >> 1, 3) // the volume is a set of bits to let through
}
`);

const PLUCK = `// One note, fading away. The volume is a set of bits to let through.
let place = 0
function pluck(stride, fade) {
  for (let volume = 65535 - fade; volume >= 0; volume -= fade) {
    place = (place + stride) & 65535
    wait(58)
    put((wave[(place >> 8) & 15] & (volume >> 8)) >> 1, 3)
  }
  wait(22)
}`;

export const twinkleRecipe = (p: TwinkleParams): Recipe => original(`// Go round a list of notes. Every time round, each note fades away faster, so the tune speeds up.
${ROUGH}
${list('strides', p.pattern)}
let fade = ${slider('Fade', p.fade, 10, 120)}
const hurry = ${slider('Hurry', p.hurry, 1, 40)}
const last = ${slider('Last fade', p.last, 11, 255)}

${TICKS}
${PLUCK}

for (let n = 1; ; n++) {
  const spot = n % 8
  wait(5475)
  if (spot === 0) {
    fade += hurry
    if (fade >= last) break
    wait(13)
  }
  wait(6)
  pluck(strides[spot % strides.length], fade)
}
`);

export const unwindRecipe = (p: UnwindParams): Recipe => original(`// Play a note, then the same one an octave lower. Sink a little and do it again.
${ROUGH}
let stride = ${slider('Starting stride', p.stride, 60, 1200)}
const sink = ${slider('Sink', p.sink, 5, 200)}
const last = ${slider('Last stride', p.last, 1, 255)}
const fade = ${slider('Fade', p.fade, 20, 255)}

${TICKS}
${PLUCK}

forever {
  const note = stride
  stride -= sink
  if (stride < last) break
  wait(stride > 255 ? 5488 : 5495)
  pluck(note, fade)
  wait(5476)
  pluck(stride >> 1, fade)
}
`);

export const octavesRecipe = (p: OctavesParams): Recipe => original(`// Walk along a wave. Halve the stride once, then double it again and again. Each time you
// double it, the note goes up by an octave.
${FINE}
let stride = ${slider('Stride', p.stride, 100, 1000)}
const fade = ${slider('Fade', p.fade, 4, 100)}
const jumps = ${slider('Jumps', p.jumps, 1, 7)}

let place = 0
let volume = 65535
let jump = -1

${TICKS}
forever {
  volume = (volume - fade) & 65535
  wait(20)
  if ((volume >> 8) & 127) {
    place = (place + stride) & 65535
    wait(35)
    put(wave[floor(place) >> 8] & (volume >> 8), 3) // the volume is a set of bits to let through
  } else {
    volume = (volume - 256) & 65535
    jump++
    if (jump >= max(1, jumps)) break
    stride = jump === 0 ? stride / 2 : stride * 2
    wait(jump === 0 ? 40 : 36)
  }
}
`);
