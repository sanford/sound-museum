import type { GWaveParams, RetriggerParams } from '../engines/gwave.ts';
import type { BlastParams } from '../engines/combo.ts';
import type { BurstParams, CrackleParams, ExplosionParams, RumbleParams } from '../engines/noise.ts';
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
const seed = (value: number) => `seed(${slider('Random seed', value, 1, 65535)})`;

export function wavetableRecipe(p: GWaveParams): Recipe {
  const shifts = p.sweepStep !== 0 && p.sweepCount !== 1;
  const single = p.pattern.length === 1 && !shifts;
  const pass = `${single
    ? '  samples(wave, { delay, cycles })'
    : '  for (const delay of delays) samples(wave, { delay, cycles })'}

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
    `  delays = shift(delays, step${p.quickShift ? ', 3)  // Joust’s player is 3 ticks quicker at this' : ')'}`,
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
  tone(fade(sine, ${p.preDecay} + i * amount), { hz })
  hold(pause)
})
`,
  };
}

export function pulseRecipe(p: PulseParams): Recipe {
  return original(`// A steady tone. The point where it switches on moves by one count each cycle.
const delay = ${slider('Delay', p.delay, 1, 100)}
const steps = ${slider('Steps', p.steps, 8, 256)}

for (let off = 0; off < steps; off++) {
  onOff({ off, on: steps - off, delay })
}
`);
}

export function burstRecipe(p: BurstParams): Recipe {
  return original(`// Random noise that gets quieter and slower with every step
const loudest = ${slider('Starting level', p.level, 1, 255)}
const fadeStep = ${slider('Fade per step', p.fade, 1, 32)}
const slowdown = ${slider('Slow-down', p.delayStep, 0, 16)}
const count = ${slider('Samples per step', p.count, 1, 128)}
${seed(p.seed)}

let delay = ${slider('Starting delay', p.startDelay, 1, 255)}

for (let level = loudest; level > 0; level -= fadeStep) {
  noise({ level, delay, count })
  delay += slowdown
}
`);
}

export function crackleRecipe(p: CrackleParams): Recipe {
  return original(`// Random flips that ${p.delayStep < 0 ? 'speed up' : 'slow down'} at every step
const start = ${slider('Starting delay', p.startDelay, 1, 255)}
const step = ${slider('Delay change', p.delayStep, -16, 16)}
const count = ${slider('Flips per step', p.count, 1, 128)}
${seed(p.seed)}

for (let delay = start; delay > 0 && delay < 256; delay += step) {
  crackle({ delay, count })
}
`);
}

/** The part that slows down and stops, shared by every explosion. */
const slowing = (speed: string, vary: boolean, count: string, shift: number, slowest?: number) => `let speed = ${speed}
  do {
    glide({ speed, vary: ${vary}, count: ${count}${slowest === undefined ? '' : `, slowest: ${slowest}`} })
    speed -= floor(speed / ${2 ** shift})
  } while (speed >= ${2 ** shift})`;

export function rumbleRecipe(p: RumbleParams): Recipe {
  const top = `// Glide from one random level to the next. Slow glides turn hiss into a roar.
// A speed of 256 moves one level per sample.
const start = ${slider('Speed', p.speed, 1, 255)} * 256
${seed(p.seed)}
`;
  if (!p.slows) {
    return original(`${top}
// The original runs until the game plays something else
glide({ speed: start, vary: ${Boolean(p.randomSpeed)}, seconds: ${slider('Seconds', p.hold / 10, 0.1, 10, 0.1)} })
`);
  }
  return original(`${top}const count = ${slider('Slow-down interval', p.segment, 50, 4000)}

${slowing('start', Boolean(p.randomSpeed), 'count', p.slowShift, p.slowest).replace(/^ {2}/gm, '')}
`);
}

export function explosionRecipe(p: ExplosionParams): Recipe {
  const laser = p.laserFrames > 0;
  return original(`${seed(p.seed)}
${laser ? `
// The same noise as the laser
function laser() {
  for (let level = 255, delay = 1; level > 0; level--, delay++) noise({ level, delay, count: 32 })
}
` : ''}
// Random flips that slow down
function zap() {
  for (let delay = 1; delay < 256; delay += ${p.zapDelayStep}) crackle({ delay, count: ${p.zapCount} })
}

// Glides between random levels, slower and slower until they stop
function blast() {
  ${slowing(`${slider('Explosion speed', p.speed, 1, 255)} * 256`, true, slider('Slow-down interval', p.segment, 50, 4000), p.slowShift)}
}

// Play each for a few video frames, then cut to the next
${laser ? `cut(${slider('Laser length', p.laserFrames, 0, 60)}, laser)\n` : ''}repeat(${slider('Zaps', p.zaps, 0, 24)}, () => cut(${slider('Zap length', p.zapFrames, 1, 30)}, zap))
${p.blasts > 1 ? `repeat(${p.blasts - 1}, () => cut(${slider('Blast spacing', p.blastFrames, 1, 60)}, blast))\n` : ''}blast()
`);
}

export function hitThenBlastRecipe(hit: string, p: BlastParams): Recipe {
  return original(`${seed(p.seed)}

// The hit: play this for a few video frames, then cut it off
cut(${slider('Hit length', p.hitFrames, 1, 60)}, () => {
${hit.trimEnd().replace(/^(?=.)/gm, '  ')}
})

// The explosion: glides between random levels, slower and slower until they stop
${slowing(`${slider('Explosion speed', p.blastSpeed, 1, 255)} * 256`, true, slider('Slow-down interval', p.segment, 50, 4000), p.slowShift).replace(/^ {2}/gm, '')}
`);
}

export function squareRecipe(p: SquareParams): Recipe {
  const inner = (first: string, indent: string) => `${indent}for (let second = ${p.secondDelay}; second !== end; second = wrap(second + step)) {
${indent}  swing({ first${first === 'first' ? '' : `: ${first}`}, second, hold${p.level === 255 ? '' : `, level: ${p.level}`} })
${p.firstStep ? `${indent}  ${first} = wrap(${first} + ${p.firstStep})\n` : ''}${indent}}`;
  const top = `// A square wave whose second half changes length at every step
const start = ${slider('First half', p.firstDelay, 1, 255)}
const step = ${slider('Second half change', p.secondStep, -32, 32)}
const end = ${slider('Sweep end', p.secondEnd, 0, 255)}
const hold = ${slider('Time per step', p.hold, 32, 2048)}
`;
  if (!p.restartStep) return original(`${top}\nlet first = start\n${inner('first', '')}\n`);
  return original(`${top}
// Sweep again and again, changing the first half each time
for (let sweep = start; sweep !== 0; sweep = wrap(sweep + ${p.restartStep})) {
  let first = sweep
${inner('first', '  ')}
}
`);
}

export function risingSquareRecipe(p: RisingSquareParams): Recipe {
  return original(`// A buzzing sweep, restarted every video frame and higher each time
const step = ${slider('Second half change', p.secondStep, -32, 32)}
const end = ${slider('Sweep end', p.secondEnd, 0, 255)}
const hold = ${slider('Time per step', p.hold, 32, 4096)}

repeat(${slider('Restarts', p.triggers, 1, 31)}, i => cut(${slider('Spacing', p.frames, 1, 12)}, () => {
  // Big steps in pitch at first, then smaller ones
  const n = 31 - i
  const first = n > 20 ? 100 + (n - 20) * 14 : n * 5

  for (let second = 1; second !== end; second = wrap(second + step)) {
    swing({ first, second, hold })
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

for (;;) {
  voices(pitch, { count })
  if (!pitch.some(p => p > 0)) break

  for (let v = 0; v < ${p.voices}; v++) {
    if (pitch[v] === joinAt && v < ${p.voices - 1}) pitch[v + 1] = joinPitch
    if (pitch[v] > 0) pitch[v]--
  }
}
`);
}
