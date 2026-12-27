/** Short programs to type in, as computer magazines once printed them. Each has one idea, and ends with something to change. */
export interface Listing {
  name: string;
  story: string;
  code: string;
  /** What to change, in words, and the change itself, so that a test can make sure it works. */
  dare: string; change: [from: string, to: string];
}

export const LISTINGS: Listing[] = [
  { name: 'DOORBELL', story: 'Two notes, one after the other. A program starts at the top and works its way down.',
    code: `beep(660, 0.25)
beep(520, 0.5)`,
    dare: 'Change 520 to 880. Is it still a doorbell, or a question?', change: ['520', '880'] },
  { name: 'LASER', story: 'Say it once, and the computer does it five times. It never gets bored.',
    code: `zap(2000, 200, 0.1).repeat(5)`,
    dare: 'Change 5 to 50.', change: ['(5)', '(50)'] },
  { name: 'ECHO', story: '`laser` is a sound with a name. The loop plays it five times, and each time it’s quieter.',
    code: `laser = zap(1600, 100)
laser.loop(5, (sound, i) => sound.quieter(i + 1))`,
    dare: 'Change quieter to faster.', change: ['quieter', 'faster'] },
  { name: 'POWER UP', story: '`sweep` makes 12 numbers, climbing from 200 to 1200. `map` turns each number into a beep.',
    code: `sweep(200, 1200, 12).map(hz => beep(hz, 0.05))`,
    dare: 'Change 12 to 100. Can you still hear the steps?', change: ['12)', '100)'] },
  { name: 'STEAM TRAIN', story: '`gap` is a number with a name. Every puff makes it a little smaller, so the train speeds up.',
    code: `let gap = 0.4
repeat(16, () => {
  noise(0.06)
  rest(gap)
  gap = gap * 0.9
})`,
    dare: 'Change 0.9 to 1.1. What does the train do now?', change: ['0.9', '1.1'] },
  { name: 'FLYING SAUCER', story: '`slider` gives you something to drag. Run it, then look below the wave.',
    code: `const low = slider('Low note', 300, 100, 1000)
const high = slider('High note', 500, 100, 1000)
const time = slider('Wobble', 0.1, 0.02, 0.5, 0.02)
repeat(8, () => {
  zap(low, high, time)
  zap(high, low, time)
})`,
    dare: 'Drag Wobble all the way to the left. Then put a slider in a program of your own.', change: ["'Wobble', 0.1", "'Wobble', 0.02"] },
  { name: 'ROBOT TUNE', story: 'The computer picks 16 notes by luck. `seed` decides the luck, so the same number always gives the same tune.',
    code: `seed(slider('Year', 1980, 1900, 2100))
const notes = ['C', 'D', 'E', 'G', 'A', 'C5']
repeat(16, () => {
  play(notes[floor(random() * 6)], 0.12)
})`,
    dare: 'Use the year you were born. That’s your tune.', change: ['1980', '2015'] },
  { name: 'STRANGE WAVE', story: 'A sound is a shape, repeated very fast. This one is drawn with math. Zoom in on the wave to see it.',
    code: `const shape = x => sin(x) * sin(3 * x)
tone(shape, { hz: 110, seconds: 1 })`,
    dare: 'Change 3 to 9, and look at the wave again.', change: ['3 *', '9 *'] },
  { name: 'MARCHING ALIENS', story: '`step` is a word the computer didn’t know. You teach it once, then use it 32 times.',
    code: `function step(hz, pause) {
  beep(hz, 0.06)
  rest(pause)
}
for (const pause of sweep(0.4, 0.05, 8)) {
  for (const hz of [98, 87, 82, 73]) {
    step(hz, pause)
  }
}`,
    dare: 'One alien is scared. Change 73 to 730.', change: ['73]', '730]'] },
];

/** A listing as it goes on the screen, with its name at the top. */
export const program = ({ name, code }: Listing) => `// ${name}\n${code}`;
