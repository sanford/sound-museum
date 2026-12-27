import type { BleepsParams, BuzzParams, ClicksParams, DropParams, HumParams, SirenParams, StairsParams, StormParams, TrioParams } from '../engines/robot.ts';
import { list, original, slider, type Recipe } from './templates.ts';

// Recipes for the sounds Williams added for Robotron, written out one output level at a time.

const TIMING = '// The waits are in ticks of the sound CPU, 895 to a millisecond, and match the original program.';

export function sirenRecipe(p: SirenParams): Recipe {
  return original(`// A square wave that slides from one pitch to another
${TIMING}
const from = ${slider('Starting delay', p.from, 1, 255)}
const to = ${slider('Ending delay', p.to, 1, 255)}
const step = ${slider('Step', p.step, 1, 32)}
const cycles = ${slider('Cycles per step', p.cycles, 1, 32)}
const repeats = ${slider('Repeats', p.repeats, 1, 255)}
const fade = ${slider('Echo fade', p.fade, 0, 64)}
let level = ${slider('Level', p.level, 128, 255)}

function slide(start, end) {
  let out = 255 - level
  let delay = start
  do {
    repeat(cycles * 2, half => {
      // A quirk: when the delay is under 6, the first half of each new pitch is much too long
      const slip = half === 0 && delay !== start && delay < 6 ? 256 : 0
      put(out, 30 + 6 * (delay + slip))
      out = 255 - out
    })
    delay += start < end ? step : -step
  } while (start < end ? delay < end : delay > end)
  put(out, ${p.back ? 153 : 180})
}

for (let i = 0; i < repeats && level >= 128; i++) {
  slide(from, to)
${p.back ? '  slide(to, from)\n  wait(6)\n' : ''}  level -= fade
}
`);
}

export function bleepsRecipe(p: BleepsParams): Recipe {
  return original(`// A string of short tones at random pitches
${TIMING}
const count = ${slider('Bleeps', p.count, 1, 128)}
const cycles = ${slider('Cycles per bleep', p.cycles, 4, 255)}
const shortest = ${slider('Shortest delay', p.lowest, 1, 128)}
const range = ${slider('Pitch range', p.range, 1, 127)}
let random = ${slider('Random seed', p.seed, 0, 255)}

repeat(count, () => {
  // A very small random number generator
  random = wrap(random * 3 + 11)
  const delay = shortest + floor(random * range / 256)

  repeat(cycles, () => {
    put(80, 30 + 6 * delay)
    put(175, 30 + 6 * delay)
  })
  put(80, 92)
})
`);
}

export function dropRecipe(p: DropParams): Recipe {
  return original(`// A square wave that drops in steps, spending the same time on each pitch
${TIMING}
const start = ${slider('Starting delay', p.from, 1, 255)}
const step = ${slider('Delay change', p.step, 1, 32)}
const hold = ${slider('Time per step', p.hold, 32, 4096)}

for (let delay = start; delay < 256; delay += step) {
  let left = hold - 1
  let high = true
  for (;;) {
    put(high ? 159 : 96, high ? 6 : 5)
    if (left <= delay) { wait(18 * left - (high ? 11 : 10)); break }
    wait(18 * delay + (high ? 0 : 4))
    left -= delay + 1
    if (left === 0) { wait(high ? 7 : 8); break }
    wait(high ? 12 : 13)
    high = !high
  }
  wait(25)
}
`);
}

export function buzzRecipe(p: BuzzParams): Recipe {
  return original(`// Pulses that drift further and further apart. The original runs until the game plays something else.
${TIMING}
const width = ${slider('Pulse width', p.width, 1, 4000)}
const growth = ${slider('Gap growth', p.growth, 0, 64)}
const seconds = ${slider('Seconds', p.hold / 10, 0.1, 10, 0.1)}

let gap = ${slider('First gap', p.gap, 1, 2000)}
let ticks = 0

while (ticks <= seconds * 894886.25) {
  put(0, 19 + 8 * gap)
  put(255, 14 + 8 * width)
  ticks += 33 + 8 * (gap + width)
  gap += growth
}
`);
}

export function clicksRecipe(p: ClicksParams): Recipe {
  return original(`// A few square pulses at each delay in the list
${TIMING}
${list('delays', p.pattern)}
${list('counts', p.pattern.map((_, i) => p.counts[i] ?? 1))}
const level = ${slider('Level', p.level, 1, 255)}

delays.forEach((delay, i) => {
  repeat(counts[i], () => {
    put(level, 9 + 49 * (delay || 256))
    put(0, 17 + 49 * (delay || 256))
  })
  wait(52)
})
`);
}

export function stairsRecipe(p: StairsParams): Recipe {
  return original(`// A stepped wave whose pitch swoops up, slows, then falls back
${TIMING}
const slowdown = ${slider('First slow-down', p.rise, 1, 128)}
const turn = ${slider('Turning speed', p.turn, -63, -1)}
const pull = ${slider('Second slow-down', p.fall, 1, 32)}
const end = ${slider('Final speed', p.end, 0, 256)}

let place = ${slider('Starting delay', p.delay, 16, 255)} * 256
let speed = ${slider('Starting speed', p.speed, -1024, -64)}

function swoop(change, target) {
  do {
    repeat(16, () => {
      const delay = floor(place / 256) || 256
      // Eight steps up, pause, eight steps down, pause
      for (let v = 0; v < 256; v += 32) put(v, 11)
      wait(18 + 20 * delay)
      for (let v = 224; v >= 0; v -= 32) put(v, 11)
      wait(46 + 20 * delay)
      place = (place + speed + 65536) % 65536
    })
    wait(wrap(speed) + change > 255 ? 35 : 29)
    speed += change
  } while (speed < target)
}

swoop(slowdown, turn)
wait(19)
swoop(pull, end)
`);
}

export function humRecipe(p: HumParams): Recipe {
  return original(`// A short wave, read more and more slowly
${TIMING}
${list('wave', p.wave)}

const start = ${slider('Starting speed', p.from, 1, 128)}
const end = ${slider('Ending speed', p.to, 0, 127)}
const count = ${slider('Samples per step', p.count, 1, 1024)}
const delay = ${slider('Delay', p.delay, 1, 100)}

// How far through the wave we are, from 0 to 255
let place = 0

for (let speed = start; speed > end; speed--) {
  repeat(count, () => {
    place = wrap(place + speed)
    put(wave[floor(place * wave.length / 256)], 48 + 6 * delay)
  })
  wait(21)
}
`);
}

export function trioRecipe(p: TrioParams): Recipe {
  const three = (name: string, values: number[]) => `const ${name} = [${values.join(', ')}]`;
  const sliders = (name: string, label: string, keys: ('delay' | 'level' | 'slide')[], min: number, max: number) =>
    `const ${name} = [${[1, 2, 3].map((n) => slider(`Wave ${n} ${label}`, p[`${keys[0]}${n as 1 | 2 | 3}`], min, max)).join(', ')}]`;
  return original(`// Three square waves added together, each sliding in pitch, with noise on top.
// Every wave has a countdown. When it runs out, that wave flips.
${TIMING}
${sliders('delay', 'delay', ['delay'], 0, 255)}
${sliders('level', 'level', ['level'], 0, 255)}
${sliders('slide', 'slide', ['slide'], -128, 127)}
${three('slideTime', [p.every1, p.every2, p.every3])}
${three('end', [p.end1, p.end2, p.end3])}
const noiseDelay = ${slider('Noise delay', p.noiseDelay, 0, 127)}
const noiseLevel = ${slider('Noise level', p.noiseLevel, 0, 127)}
const fadeTime = ${slider('Fade time', p.fadeEvery, 1, 255)}
let random = ${slider('Random seed', p.seed, 0, 255)}

// Where each countdown starts: three waves, then the noise
const count = [${p.firstDelay.join(', ')}]
const slideCount = [${p.firstSlide.join(', ')}]

let sum = 128
let halvings = 0
let playing = true

function flip(v) {
  wait(v < 2 ? 18 : 14)
  if (slideCount[v] > 0) {
    wait(11)
    slideCount[v]--
    if (slideCount[v] === 0) {
      wait(30)
      slideCount[v] = slideTime[v]
      delay[v] = wrap(delay[v] + slide[v])
      // The sound is over when a wave reaches its end pitch
      if (delay[v] === end[v]) { playing = false; return }
      wait(6)
    }
  }
  count[v] = delay[v]
  sum = wrap(sum + level[v])
  level[v] = wrap(-level[v])
  wait(37 + 2 * halvings)
  put(floor(sum / 2 ** halvings), 13)
}

function hiss() {
  wait(7)
${p.jitter ? '' : '  if (noiseDelay === 0) return\n'}  count[3] = noiseDelay
  random = wrap(random * 3 + 11)
  wait(30)
  slideCount[3] = wrap(slideCount[3] - 1)
  if (slideCount[3] === 0) {
    slideCount[3] = fadeTime
    wait(22)
    halvings++
    if (halvings === 7) { playing = false; return }
    wait(5)
  }
  const noise = random & noiseLevel
  const down = random > 127
  wait((down ? 38 : 40) + 2 * halvings)
  put(floor(wrap(down ? sum - noise : sum + noise) / 2 ** halvings), 14)
}

while (playing) {
  wait(7)
${p.jitter ? '  // Wait a random time before each step\n  wait(17 + 6 * floor(random / 8))\n' : ''}  for (let v = 0; v < 4; v++) {
    wait(10)
    count[v] = wrap(count[v] - 1)
    if (count[v] === 0) {
      if (v < 3) flip(v)
      else hiss()
      break
    }
  }
}
`);
}

export function stormRecipe(p: StormParams): Recipe {
  return original(`// Noise that swells and fades. When it reaches certain volumes, a swooping tone joins in.
${TIMING}
const interval = ${slider('Time per level', p.interval, 1, 255)}
const swell = ${slider('Swell', p.swell, 4, 64, 4)}
const fade = ${slider('Fade', p.fade, 1, 32)}
seed(${slider('Random seed', p.seed, 1, 65535)})

// Noise volume that starts the tone, tone speed, change in speed, steps between changes, speed to stop at
const swoops = [
${p.swoops.map((s) => `  [${s.join(', ')}],`).join('\n')}
]

let next = 1
let [trigger, speed, change, every, end] = swoops[0]
let tone = 0
let toneChange = 0
let place = 0
let steps = 14
let noise = 0

// The output is a triangle wave plus the noise. It is sent again after every bit of work.
function send() {
  place = wrap(place + tone)
  const up = place < 128
  wait(up ? 16 : 18)
  put((up ? place : 255 - place) + noise, 10)
}

function play(volume, change2) {
  let drawn = 0
  wait(32)
  for (;;) {
    wait(44)
    send()

    // Pick silence or full volume at random
    const on = bit()
    wait(on ? 52 : 49)
    send()
    noise = on ? floor(volume / 2) : 0
    wait(49)
    send()

    // Change the volume every so often
    wait(18)
    drawn++
    if (drawn === interval) {
      drawn = 0
      volume += change2
      if (volume > 255 || volume < 0) volume = 0
      wait(29)
    } else wait(25)
    send()

    // Bend the tone
    wait(21)
    steps = wrap(steps - 1)
    if (steps === 0) {
      steps = every
      tone = wrap(tone + toneChange)
      wait(27)
    } else wait(volume ? 21 : 25)
    send()

    // Stop the tone when it reaches its last speed, and line up the next one
    wait(18)
    if (tone === end) {
      tone = toneChange = place = 0
      wait(40)
      if (next < swoops.length) {
        [trigger, speed, change, every, end] = swoops[next]
        next++
        wait(77)
      } else trigger = 0
    } else {
      wait(11)
      if (volume === 0) { wait(17); return }
      wait(5)
    }
    wait(8)
    send()

    // Start the tone when the noise reaches the right volume
    wait(15)
    if (trigger === 0) wait(17)
    else if (trigger !== volume) wait(16)
    else {
      wait(40)
      trigger = 0
      tone = speed
      toneChange = change
    }
  }
}

play(16, swell)
wait(65)
play(252, -fade)
`);
}
