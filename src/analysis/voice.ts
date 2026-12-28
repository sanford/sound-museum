import type { DacStream } from '../engines/types.ts';
import type { Explanation } from './kit.ts';

const RATE = 48000;

/** A recording, as numbers for the speaker. */
const recorded = (sound: Float32Array) => (_max: number, clock: number): DacStream => ({
  times: Array.from(sound, (_, i) => (i * clock) / RATE), values: Array.from(sound, (v) => 128 + 127 * v), length: (sound.length * clock) / RATE, truncated: false,
});

/** A simpler chip whose nudges are always the same size, to show why the real one is cleverer. */
function plainChip(sound: Float32Array, rate: number, nudge: number) {
  return (_max: number, clock: number): DacStream => {
    const out: DacStream = { times: [], values: [], length: 0, truncated: false };
    let level = 0;
    for (let i = 0; i < Math.floor((sound.length * rate) / RATE); i++) {
      level += sound[Math.floor((i * RATE) / rate)] * 100 > level ? nudge : -nudge;
      out.times.push(out.length);
      out.values.push(128 + level);
      out.length += clock / rate;
    }
    return out;
  };
}

export function explainVoice(before: Float32Array, even: Float32Array, bits: number, clock: number, finished: (max: number, clock: number) => DacStream): Explanation {
  const seconds = before.length / RATE;
  const rate = seconds ? bits / seconds : 15500;
  const kilobytes = (n: number) => (n / 1024).toFixed(n < 10240 ? 1 : 0);
  return {
    gist: 'a voice squeezed into single bits',
    steps: [
      { title: 'Start with a voice', text: `A voice is a wobble in the air. A microphone turns it into numbers, 48,000 of them for every second. That’s far too many for an old arcade game: this one line would need ${kilobytes(before.length * 2)} KB, and the whole game had only a few dozen.`, picture: 'whole', render: recorded(before) },
      { title: 'Even it out', text: 'People get loud and quiet as they speak, and the quiet parts would get lost in the chip. So lift the soft parts and hold back the loud ones. Radio stations do this too.', picture: 'whole', render: recorded(even) },
      { title: 'Keep only “up” or “down”', text: 'Now the trick. Forget the numbers. Just ask, thousands of times a second: is the voice above me or below me? Take one small step that way. Each answer is a single bit, a 1 or a 0. But when every step is the same size, it can’t keep up with the voice, so it comes out muffled and dull.', picture: { close: clock * 0.012, loudest: true }, render: plainChip(even, rate, 2) },
      { title: 'Take bigger steps to catch up', text: `The real chip is cleverer. If it gets the same answer three times in a row, it must be falling behind, so it takes bigger steps. When the answers start to change, it calms down again. Now ${bits.toLocaleString('en-US')} bits, about ${kilobytes(bits / 8)} KB, hold the whole line. The fuzz you hear is the chip always overshooting a little and turning back.`, picture: 'whole', render: finished },
    ],
    tries: [
      { text: 'Turn it into a giant. Raise “Ticks between bits” to 90.', set: { ticks: 90 } },
      { text: 'Overload the chip. Raise “Volume into the chip” to 100%.', set: { volume: 100 } },
    ],
  };
}
