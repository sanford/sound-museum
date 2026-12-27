import type { GWaveParams, RetriggerParams } from '../engines/gwave.ts';
import type { BlastParams } from '../engines/combo.ts';
import { slowestSpeed, type BurstParams, type CrackleParams, type ExplosionParams, type RumbleParams } from '../engines/noise.ts';
import type { PulseParams } from '../engines/pulse.ts';
import type { RiserParams, RisingSquareParams, ScreamParams, SquareParams } from '../engines/tones.ts';

/** Recipes written from a sound's settings, so changes made with the controls show up in the code. */
export interface Recipe { name: string; code: string }

/** A slider whose range always includes its value. */
export const slider = (label: string, value: number, min: number, max: number, step?: number) =>
  `slider('${label}', ${value}, ${Math.min(min, value)}, ${Math.max(max, value)}${step ? `, ${step}` : ''})`;

export function list(name: string, values: number[]): string {
  if (values.length <= 16) return `const ${name} = [${values.join(', ')}]`;
  const rows = [];
  for (let i = 0; i < values.length; i += 18) rows.push(`  ${values.slice(i, i + 18).join(', ')},`);
  return `const ${name} = [\n${rows.join('\n')}\n]`;
}

export const original = (code: string): Recipe => ({ name: 'Original recipe', code });
/** The sound board's random number generator, written out. */
export const randomBits = (value: number) => `// Random bits, made as the original did. Sixteen bits shuffle along by one, and
// the new bit at the top comes from comparing two of the old ones.
let random = ${slider('Random seed', value, 1, 65535)}
function bit(mix = random) {
  const out = random & 1
  const top = ((mix >> 3) ^ random) & 1
  random = (top << 15) | (random >> 1)
  return out
}`;

export const TICKS = '// The waits are in ticks of the sound CPU, 895 to a millisecond, and match the original program.';

/** Glide between random levels: the heart of every explosion, and of Thrust. */
const glideFunction = (vary: boolean, slowest?: number) => `// Pick a random level and slide to it, one small step per sample. Then pick another.
// A speed of 256 moves one level per sample. Fast slides sound like a hiss.
// Slow ones take longer to reach each level, which rounds it off into a roar.
let level = output()
function glide(speed, count) {
  for (;;) {
    bit(level) // the current level helps to stir the random bits
    const target = random & 255
    const up = target >= level
    const step = ${vary ? `((speed >> 8) & (random >> 8)) * 256 + speed % 256${slowest === undefined ? '' : ` + ${slowest * 256}`} // up to the full speed` : 'speed'}
    let place = level * 256 + speed % 256 // where we are, in 1/256ths of a level
    wait(${52 + (vary ? 3 : 0) + (slowest === undefined ? 0 : 3)})

    for (;;) {
      count--
      if (count === 0) { wait(15); return }
      wait(13)
      put(level, 10)
      place += up ? step : -step
      if (place < 0 || place > 65535) break
      level = floor(place / 256)
      wait(7)
      if (up ? level > target : level <= target) { wait(up ? 4 : 0); break }
    }
    level = target
    wait(8)
    put(level, 4)
  }
}`;

/** One stretch of square wave. */
const swingFunction = `// Flip the output up and down, waiting \`first\` then \`second\`, until the time is up
let out = 255
function swing(first, second) {
  let left = hold
  wait(4)
  for (let half = 0; ; half = 1 - half) {
    wait(half ? 6 : 9)
    out = 255 - out
    put(out, half ? 3 : 0)
    const pause = (half ? second : first) || 256
    if (left <= pause) { wait(14 * left - 6); break }
    wait(14 * pause + (half ? 4 : 0))
    left -= pause
  }
  // Always finish at the top
  wait(out < 128 ? 17 : 15)
  out = max(out, 255 - out)
  put(out, 27)
}`;

export function wavetableRecipe(p: GWaveParams): Recipe {
  const shifts = p.sweepStep !== 0 && p.sweepCount !== 1;
  const single = p.pattern.length === 1 && !shifts;
  const halve = p.half ? ', halve: true' : '';
  const pass = `${single
    ? `  samples(wave, { delay, cycles${halve} })`
    : `  for (const delay of delays) samples(wave, { delay, cycles${halve} })`}

  // Lose some sixteenths of the original. Below zero, it wraps around to 255.
  // The sound waits while the CPU works this out.
  wave = fade(wave, amount, original)`;
  const passes = `repeat(passes, () => {\n${pass}\n})`;
  const lines = [
    '// One cycle of the wave, as a list of levels',
    list('original', p.wave),
    '',
    ...(single
      ? [`const delay = ${slider('Delay', p.pattern[0], 1, 255)}`]
      : ['// How long to wait between samples: one entry for each pitch', list('delays', p.pattern).replace('const', shifts ? 'let' : 'const')]),
    `const cycles = ${slider('Cycles per step', p.cycles, 1, 32)}`,
    `const passes = ${slider('Passes', p.echoes || 256, 1, 256)}`,
    `const amount = ${slider('Fade per pass', p.echoDecay, 0, 15)}`,
    `const start = ${slider('Fade at start', p.preDecay, 0, 32)}`,
    ...(shifts ? [`const step = ${slider('Pitch shift', p.sweepStep, -16, 16)}`, `const limit = ${slider('Shift limit', p.sweepCount || 256, 1, 256)}`] : []),
    '',
    'let wave = fade(original, start)',
    '',
  ];
  if (!shifts) return original([...lines, passes, ''].join('\n'));
  return original([
    ...lines,
    'for (let n = 0; n < limit && delays.length; n++) {',
    passes.replace(/^(?=.)/gm, '  '),
    '',
    '  // Shift every delay, then start again from a fresh copy of the wave.',
    '  // Delays that go out of range drop out of the list.',
    `  delays = shift(delays, step${p.quickShift ? `, ${p.quickShift})  // This game’s player is ${p.quickShift} ticks quicker at this` : ')'}`,
    '  if (amount && delays.length) wave = fade(original, start)',
    '}',
    '',
  ].join('\n'));
}

export function warpRecipe(p: RetriggerParams): Recipe {
  return original(`// One cycle of the wave, as a list of levels
${list('original', p.wave)}

// How long to wait between samples: one entry for each pitch
${list('delays', p.pattern).replace('const', 'let')}

const cycles = ${slider('Cycles per step', p.cycles, 1, 32)}
const step = ${slider('Pitch shift', p.sweepStep, -16, 16)}
const start = ${slider('Fade at start', p.preDecay, 0, 32)}
let wave = fade(original, start)

function restart(frames) {
  cut(frames, () => {
    repeat(${p.echoes || 256}, () => {
      for (const delay of delays) samples(wave, { delay, cycles })
      wave = fade(wave, ${p.echoDecay}, original)
    })
  })
  // Each restart is a little higher than the last
  delays = shift(delays, step)
  wave = fade(original, start)
}

repeat(${slider('Slow triggers', p.slowHits, 1, 128)}, () => restart(${p.slowFrames}))
repeat(${slider('Fast triggers', p.fastHits, 0, 192)}, () => restart(${p.fastFrames}))
`);
}

/** Start, with a generated sine in place of the table. */
export function modernStart(p: GWaveParams, clock: number): Recipe {
  const size = p.wave.length;
  const hz = Math.round(clock / (size * (25 + 6 * (p.pattern[0] || 256))));
  const pause = Math.round(((99 + (p.echoDecay ? 27 + size * (65 + 12 * p.echoDecay) : 11)) / clock) * 10000) / 10;
  return {
    name: 'Modern recipe',
    code: `// The same idea, with a generated sine in place of the list of numbers
const hz = ${slider('Pitch (Hz)', hz, 20, 1000)}
const passes = ${slider('Passes', p.echoes || 256, 1, 512)}
const amount = ${slider('Fade per pass', p.echoDecay, 0, 15)}

// The original CPU paused here to work out each fade.
// Set this to 0 to hear the sound without it.
const pause = ${slider('Pause (ms)', pause, 0, 20, 0.1)}

repeat(passes, i => {
  tone(fade(sine, ${p.preDecay} + i * amount), { hz, cycles: 1 })
  hold(pause)
})
`,
  };
}

export function pulseRecipe(p: PulseParams): Recipe {
  return original(`// A steady tone. The point where it switches on moves by one count each cycle.
const delay = ${slider('Delay', p.delay, 1, 100)}
const steps = ${slider('Steps', p.steps, 8, 256)}

${TICKS}
const count = 15 + 6 * delay
wait(7)
put(0, 4)
for (let off = 0; off < steps; off++) {
  const on = steps - off
  wait(off * count + 15)
  put(255, on * count - 1)
  put(0, 10)
}
`);
}

export function burstRecipe(p: BurstParams): Recipe {
  return original(`// Random noise that gets quieter and slower with every step
const loudest = ${slider('Starting level', p.level, 1, 255)}
const fadeStep = ${slider('Fade per step', p.fade, 1, 32)}
const slowdown = ${slider('Slow-down', p.delayStep, 0, 16)}
const count = ${slider('Samples per step', p.count, 1, 128)}

${randomBits(p.seed)}

${TICKS}
let delay = ${slider('Starting delay', p.startDelay, 1, 255)}

for (let level = loudest; level > 0; level -= fadeStep) {
  wait(12)
  repeat(count, () => {
    // Each sample is either silent or at full level
    const on = bit()
    wait(on ? 40 : 37)
    put(on ? level : 0, 10 + 8 * delay)
  })
  wait(29)
  delay += slowdown
}
`);
}

export function crackleRecipe(p: CrackleParams): Recipe {
  return original(`// Random flips that ${p.delayStep < 0 ? 'speed up' : 'slow down'} at every step
const start = ${slider('Starting delay', p.startDelay, 1, 255)}
const step = ${slider('Delay change', p.delayStep, -16, 16)}
const count = ${slider('Flips per step', p.count, 1, 128)}

${randomBits(p.seed)}

${TICKS}
let out = 255
wait(11)
put(out, 4)
for (let delay = start; delay > 0 && delay < 256; delay += step) {
  wait(3)
  repeat(count, () => {
    // Toss a coin: flip the output, or leave it alone
    const flip = bit()
    wait(flip ? 36 : 30)
    if (flip) { out = 255 - out; put(out) }
    wait(9 + 6 * delay)
  })
  wait(14)
}
`);
}

/** The part that slows down and stops, shared by every explosion. */
const slowing = (speed: string, count: string, shift: number) => `level = output()
let speed = ${speed}
wait(27)
for (;;) {
  glide(speed, ${count})
  // Lose some of the speed, and stop once there is too little left to lose
  speed -= floor(speed / ${2 ** shift})
  if (speed < ${2 ** shift}) break
  wait(speed < 256 ? 56 : 50)
  level = output()
}`;
const indent = (code: string) => code.replace(/^(?=.)/gm, '  ');

export function rumbleRecipe(p: RumbleParams): Recipe {
  const top = `${randomBits(p.seed)}

${TICKS}
${glideFunction(Boolean(p.randomSpeed), slowestSpeed(p))}
`;
  if (!p.slows) {
    return original(`// A roar, made from random levels
const start = ${slider('Speed', p.speed, 1, 255)} * 256
const seconds = ${slider('Seconds', p.hold / 10, 0.1, 10, 0.1)}

${top}
// The original runs until the game plays something else. There are 60.096 video frames in a second.
cut(seconds * 60.096, () => {
  wait(27)
  glide(start, ${p.segment})
  for (;;) glide(start, 65536)
})
`);
  }
  return original(`// A roar that slows down until it stops, made from random levels
const start = ${slider('Speed', p.speed, 1, 255)} * 256
const count = ${slider('Slow-down interval', p.segment, 50, 4000)}

${top}
${slowing('start', 'count', p.slowShift)}
`);
}

export function explosionRecipe(p: ExplosionParams): Recipe {
  const laser = p.laserFrames > 0;
  return original(`${randomBits(p.seed)}

${TICKS}
${laser ? `
// The same noise as the laser: each sample is either silent or at full level
function laser() {
  for (let level = 255, delay = 1; level > 0; level--, delay++) {
    wait(12)
    repeat(32, () => {
      const on = bit()
      wait(on ? 40 : 37)
      put(on ? level : 0, 10 + 8 * delay)
    })
    wait(29)
  }
}
` : ''}
// Random flips that slow down
function zap() {
  let out = 255
  wait(11)
  put(out, 4)
  for (let delay = 1; delay < 256; delay += ${p.zapDelayStep}) {
    wait(3)
    repeat(${p.zapCount}, () => {
      const flip = bit()
      wait(flip ? 36 : 30)
      if (flip) { out = 255 - out; put(out) }
      wait(9 + 6 * delay)
    })
    wait(14)
  }
}

${glideFunction(true)}

// Slower and slower glides, until they stop
function blast() {
${indent(slowing(`${slider('Explosion speed', p.speed, 1, 255)} * 256`, slider('Slow-down interval', p.segment, 50, 4000), p.slowShift))}
}

// Play each for a few video frames, then cut to the next
${laser ? `cut(${slider('Laser length', p.laserFrames, 0, 60)}, laser)\n` : ''}repeat(${slider('Zaps', p.zaps, 0, 24)}, () => cut(${slider('Zap length', p.zapFrames, 1, 30)}, zap))
${p.blasts > 1 ? `repeat(${p.blasts - 1}, () => cut(${slider('Blast spacing', p.blastFrames, 1, 60)}, blast))\n` : ''}blast()
`);
}

export function hitThenBlastRecipe(hit: string, p: BlastParams): Recipe {
  return original(`// The hit: play this for a few video frames, then cut it off
cut(${slider('Hit length', p.hitFrames, 1, 60)}, () => {
${hit.trimEnd().replace(/^(?=.)/gm, '  ')}
})

// The explosion
${randomBits(p.seed)}

${TICKS}
${glideFunction(true)}

// Slower and slower glides, until they stop
${slowing(`${slider('Explosion speed', p.blastSpeed, 1, 255)} * 256`, slider('Slow-down interval', p.segment, 50, 4000), p.slowShift)}
`);
}

export function squareRecipe(p: SquareParams): Recipe {
  const inner = (first: string, indent: string) => `${indent}for (let second = ${p.secondDelay}; second !== end; second = wrap(second + step)) {
${indent}  swing(${first}, second)
${p.firstStep ? `${indent}  ${first} = wrap(${first} + ${p.firstStep})\n` : ''}${indent}}`;
  const top = `// A square wave whose second half changes length at every step
const start = ${slider('First half', p.firstDelay, 1, 255)}
const step = ${slider('Second half change', p.secondStep, -32, 32)}
const end = ${slider('Sweep end', p.secondEnd, 0, 255)}
const hold = ${slider('Time per step', p.hold, 32, 2048)}

${TICKS}
${swingFunction}

wait(8)
${p.level === 255 ? '' : `out = ${p.level}\n`}put(out, 14)
`;
  if (!p.restartStep) return original(`${top}\nlet first = start\n${inner('first', '')}\n`);
  return original(`${top}
// Sweep again and again, changing the first half each time
for (let sweep = start; sweep !== 0; sweep = wrap(sweep + ${p.restartStep})) {
  let first = sweep
${inner('first', '  ')}
  wait(32)
}
`);
}

export function risingSquareRecipe(p: RisingSquareParams): Recipe {
  return original(`// A buzzing sweep, restarted every video frame and higher each time
const step = ${slider('Second half change', p.secondStep, -32, 32)}
const end = ${slider('Sweep end', p.secondEnd, 0, 255)}
const hold = ${slider('Time per step', p.hold, 32, 4096)}

${TICKS}
${swingFunction}

repeat(${slider('Restarts', p.triggers, 1, 31)}, i => cut(${slider('Spacing', p.frames, 1, 12)}, () => {
  // Big steps in pitch at first, then smaller ones
  const n = 31 - i
  const first = n > 20 ? 100 + (n - 20) * 14 : n * 5

  wait(8)
  out = 255
  put(out, 14)

  for (let second = 1; second !== end; second = wrap(second + step)) {
    swing(first, second)
  }
}))
`);
}

export function riserRecipe(p: RiserParams): Recipe {
  return original(`// One short wave, played faster and faster
${list('wave', p.wave)}

const start = ${slider('Starting speed', p.speed, 1, 4000)}
const rise = ${slider('Rise', p.rise, 1, 100)}

// The speed is a 16-bit number, so the sound ends when it overflows
for (let speed = start; speed < 65536; speed += rise) {
  samples(wave, { speed, cycles: 16 })
}
`);
}

export function screamRecipe(p: ScreamParams): Recipe {
  return original(`// Falling square waves. Each new voice is an echo of the last, at half the volume.
const joinAt = ${slider('Echo delay', p.joinAt, 1, 126)}
const joinPitch = ${slider('Echo pitch', p.joinPitch, 2, 127)}
const count = ${slider('Fall time', p.hold, 16, 1024)}

const pitch = [${slider('Starting pitch', p.pitch, 2, 127)}, 0, 0, 0]

${TICKS}
const phase = [0, 0, 0, 0] // how far each voice is through its cycle, from 0 to 255
for (;;) {
  repeat(count, () => {
    let sum = 0
    wait(11)
    for (let v = 0; v < 4; v++) {
      phase[v] = wrap(phase[v] + pitch[v])
      wait(41)
      // The second half of the cycle is on. Each voice adds half as much as the one before.
      if (phase[v] > 127) { sum += 128 / 2 ** v; wait(3) }
    }
    wait(5)
    put(sum, 10)
  })
  if (!pitch.some(p => p > 0)) break

  wait(107)
  for (let v = 0; v < 4; v++) {
    if (pitch[v] === 0) continue
    wait(15)
    if (pitch[v] === joinAt) {
      wait(8)
      if (v < ${p.voices - 1}) pitch[v + 1] = joinPitch
    }
    pitch[v]--
  }
}
`);
}
