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
  repeat(seconds * 8000, () => {
    put(bit() * 255, SECOND / 8000)
  })
  put(128)
}` },
  { name: 'boom', example: 'boom(1.5)', meaning: 'Noise that gets quieter and slower.', code: `function boom(seconds = 1) {
  for (const loud of sweep(255, 0, 50)) {
    const flips = 400 + loud * 20
    repeat(seconds / 50 * flips, () => {
      put(bit() * loud, SECOND / flips)
    })
  }
}` },
  { name: 'siren', example: 'siren(400, 900, 3)', meaning: 'Two zaps, up and down, again and again.', code: `function siren(low = 400, high = 900, times = 2) {
  repeat(times, () => {
    zap(low, high, 0.3)
    zap(high, low, 0.3)
  })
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

export const SIMPLE_CODE = SIMPLE.map((w) => w.code).join('\n');
