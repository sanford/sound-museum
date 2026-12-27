/** Recipes in the museum's sound language. See src/recipes/runtime.ts for the words. */
export interface Recipe { name: string; code: string }

export const START: Recipe[] = [
  {
    name: 'Original recipe',
    code: `// Williams' sine wave: 72 numbers, as stored in the sound ROM
const original = [
  138, 149, 160, 171, 181, 191, 200, 209, 218, 225, 232, 238, 243, 247, 251, 253, 254, 255,
  254, 253, 251, 247, 243, 238, 232, 225, 218, 209, 200, 191, 181, 171, 160, 149, 138, 127,
  117, 106, 95, 84, 74, 64, 55, 46, 37, 30, 23, 17, 12, 8, 4, 2, 1, 0,
  1, 2, 4, 8, 12, 17, 23, 30, 37, 46, 55, 64, 74, 84, 95, 106, 117, 127,
]

const delay = slider('Delay', 8, 1, 60)
const passes = slider('Passes', 256, 1, 512)
const amount = slider('Fade per pass', 1, 0, 15)

let wave = fade(original, 1)

repeat(passes, () => {
  samples(wave, { delay })

  // Lose 1/16 of the original. Below zero, it wraps round to 255.
  // This took the CPU 6 ms, and the sound waits for it.
  wave = fade(wave, amount, original)
})
`,
  },
  {
    name: 'Modern recipe',
    code: `// The same idea, with a generated sine in place of the list of numbers
const hz = slider('Pitch (Hz)', 170, 20, 1000)
const passes = slider('Passes', 256, 1, 512)
const amount = slider('Fade per pass', 1, 0, 15)

// The original CPU paused here to work out each fade.
// Set this to 0 to hear the sound without it.
const pause = slider('Pause (ms)', 6.3, 0, 20, 0.1)

repeat(passes, i => {
  tone(fade(sine, 1 + i * amount), { hz })
  hold(pause)
})
`,
  },
];

export const FIRE: Recipe[] = [
  {
    name: 'Original recipe',
    code: `// Random noise that gets quieter and slower with every step
const slowdown = slider('Slow-down', 1, 0, 16)
const count = slider('Samples per step', 32, 1, 128)
seed(slider('Random seed', 15360, 1, 65535))

let delay = slider('Starting delay', 1, 1, 255)

for (let level = 255; level > 0; level--) {
  noise({ level, delay, count })
  delay += slowdown
}
`,
  },
];

export const LANDER_GRAB: Recipe[] = [
  {
    name: 'Original recipe',
    code: `// One short wave, played faster and faster
const wave = [140, 91, 182, 64, 191, 73, 164, 115, 115, 164, 73, 191, 64, 182, 91, 140]

const start = slider('Starting speed', 100, 1, 4000)
const rise = slider('Rise', 1, 1, 100)

// The speed is a 16-bit number, so the sound ends when it overflows
for (let speed = start; speed < 65536; speed += rise) {
  samples(wave, { speed, cycles: 16 })
}
`,
  },
];
