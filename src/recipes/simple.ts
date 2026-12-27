import { blocks } from './blocks.ts';

/**
 * Words for a first sound. Each is written in the recipe language itself, and the code shown beside
 * the BLIP-64 editor is the very code that runs.
 */
export const SIMPLE: { name: string; example: string; meaning: string; code: string }[] = [
  { name: 'beep', example: 'beep(440)', meaning: 'One plain note. Bigger numbers sound higher.', code: `function beep(hz = 440, seconds = 0.2) {
  tone(square, { hz, seconds })
  put(128) // back to the middle
}` },
  { name: 'zap', example: 'zap(1600, 100)', meaning: 'Slides from one note to another. Swap the numbers to slide up.', code: `function zap(from = 1600, to = 100, seconds = 0.3) {
  for (const hz of sweep(from, to, 60)) {
    tone(square, { hz, seconds: seconds / 60 })
  }
  put(128)
}` },
  { name: 'noise', example: 'noise(0.5)', meaning: 'Flips a coin 8,000 times a second. Heads is out, tails is in.', code: `function noise(seconds = 0.3) {
  repeat(seconds * 8000) {
    put(bit() * 255, SECOND / 8000)
  }
  put(128)
}` },
  { name: 'boom', example: 'boom(1.5)', meaning: 'Noise that gets quieter and slower.', code: `function boom(seconds = 1) {
  for (const loud of sweep(255, 0, 50)) {
    const flips = 400 + loud * 20
    repeat(seconds / 50 * flips) {
      put(bit() * loud, SECOND / flips)
    }
  }
}` },
  { name: 'siren', example: 'siren(400, 900, 3)', meaning: 'Two zaps, up and down, again and again.', code: `function siren(low = 400, high = 900, times = 2) {
  repeat(times) {
    zap(low, high, 0.3)
    zap(high, low, 0.3)
  }
}` },
  { name: 'play', example: "play('C E G C5')", meaning: 'Plays a tune. Use a dash for a rest, and a number for how high.', code: `function play(notes, seconds = 0.2) {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  for (const note of notes.toUpperCase().split(' ')) {
    const step = names.indexOf(note.replace(/[0-9]/, ''))
    const octave = Number(note.replace(/[^0-9]/g, '') || 4)
    if (step < 0) rest(seconds)
    else beep(440 * 2 ** (octave - 4 + (step - 9) / 12), seconds)
  }
}` },
  { name: 'rest', example: 'rest(0.2)', meaning: 'Silence, in seconds.', code: `function rest(seconds = 0.2) {
  hold(seconds * 1000)
}` },
];

/**
 * What a sound can do, after a dot. Each makes a new sound out of its `steps`: a list of [level, ticks] pairs.
 * This code runs too.
 */
export const CHANGES: typeof SIMPLE = [
  { name: 'repeat', example: 'beep(440).repeat(3)', meaning: 'Plays it that many times.', code: `repeat(times = 2) {
  return sound(Array(floor(times)).fill(this.steps).flat())
}` },
  { name: 'loop', example: 'zap(1600, 100).loop(5, (sound, i) => sound.quieter(i + 1))', meaning: 'Repeats, with a change each time. `i` counts 0, 1, 2 and so on.', code: `loop(times = 2, change = (sound, i) => sound) {
  const all = []
  for (let i = 0; i < times; i++) all.push(change(this, i).steps)
  return sound(all.flat())
}` },
  { name: 'then', example: 'beep(660).then(beep(520))', meaning: 'Joins another sound to the end, to make one longer sound.', code: `then(next) {
  return sound([...this.steps, ...next.steps])
}` },
  { name: 'backwards', example: 'boom(1).backwards()', meaning: 'Plays it from the end to the start.', code: `backwards() {
  return sound([[128, 0], ...this.steps].reverse())
}` },
  { name: 'faster', example: 'zap(1600, 100).faster(2)', meaning: 'Squeezes the wave, so it’s shorter and higher too.', code: `faster(times = 2) {
  return sound(this.steps.map(([level, ticks]) => [level, ticks / times]))
}` },
  { name: 'slower', example: 'zap(1600, 100).slower(4)', meaning: 'Stretches the wave, so it’s longer and lower too.', code: `slower(times = 2) {
  return this.faster(1 / times)
}` },
  { name: 'map', example: 'beep(220).map((level, along) => 128 + (level - 128) * sin(along * 30))', meaning: 'Changes every level in the wave, with math of your own. `along` goes from 0 at the start to 1 at the end.', code: `map(change) {
  const steps = this.steps
  return sound(steps.map(([level, ticks], i) => [change(level, i / steps.length), ticks]))
}` },
  { name: 'quieter', example: 'beep(440).quieter(4)', meaning: 'Makes the wave smaller. 128 is the middle.', code: `quieter(times = 2) {
  return this.map((level) => 128 + (level - 128) / times)
}` },
  { name: 'louder', example: 'boom(1).louder(3)', meaning: 'Makes the wave bigger. What doesn’t fit is cut off, so it gets rough.', code: `louder(times = 2) {
  return this.quieter(1 / times)
}` },
  { name: 'fadeOut', example: 'noise(1).fadeOut()', meaning: 'Starts at full size and shrinks to nothing.', code: `fadeOut() {
  return this.map((level, along) => 128 + (level - 128) * (1 - along))
}` },
  { name: 'fadeIn', example: 'noise(1).fadeIn()', meaning: 'Starts from nothing and grows to full size.', code: `fadeIn() {
  return this.map((level, along) => 128 + (level - 128) * along)
}` },
];

/** The words, then what sounds can do. The last line lets every word hand back the sound it made. */
export const SIMPLE_CODE = `${blocks(SIMPLE.map((w) => w.code).join('\n'))}
$teach({ ${CHANGES.map((w) => w.code).join(',\n')} });
${SIMPLE.map(({ name }) => `${name} = $word(${name});`).join(' ')}`;
