import { renderDrone, renderOrgan, renderStatic, type DroneParams, type OrganParams, type StaticParams } from '../engines/sinistar.ts';
import { loop, dial, count, hz, play, seconds, some, steady, type Explain, type Step } from './kit.ts';

export const explainOrgan: Explain<OrganParams> = (p, clock) => {
  const bits = [0, 1, 2, 3, 4, 5, 6].filter((b) => p.voices & (1 << b));
  const pitch = (delay: number, bit: number) => clock / ((72 + delay) * 2 ** (bit + 1));
  const first: OrganParams = { ...p, count2: 0, count3: 0 };
  /** How one bit of the count moves the speaker: out for so many counts, then in for as many. */
  const beat = (bit: number, out: string) => (bit ? `${out} for ${count(2 ** bit)} counts, then back in for ${count(2 ** bit)}` : `${out} on one count and back in on the next`);
  const long = (p.count1 * (72 + p.delay1) + p.count2 * (72 + p.delay2) + p.count3 * (72 + p.delay3)) / clock;
  const steps: Step[] = [{ title: 'Start by counting', text: `The program just counts: one, two, three, four. ${beat(bits[0] ?? 0, 'The speaker goes out')}. It counts so fast that the speaker moves out and in ${hz(pitch(p.delay1, bits[0] ?? 0))}, and you hear a note.`, picture: { close: (clock / pitch(p.delay1, bits[0] ?? 0)) * 4 }, render: play(renderOrgan, { ...first, voices: 1 << (bits[0] ?? 0) }) }];
  if (bits.length > 1) steps.push({ title: 'Add a deeper copy', text: `Now use the same count for a slower beat: ${beat(bits[1], 'out')}. That makes a second note, ${bits[1] - bits[0] === 1 ? 'exactly half as fast. Musicians call that an octave lower' : 'deeper, and exactly in step with the first'}.${bits.length > 2 ? ' Slower beats still make deeper notes.' : ''} Add ${bits.length > 2 ? `all ${count(bits.length)}` : 'the two'} together. They fit so well that you hear one bigger, richer note, like an organ with several pipes open.`, picture: { close: (clock / pitch(p.delay1, bits[bits.length - 1])) * 3 }, render: play(renderOrgan, first) });
  steps.push({ title: 'Play three notes', text: `Count at three different speeds, one after another. Faster counting gives a higher note. Three notes in ${seconds(long)}, and it says “look over here”.`, picture: { pitch: ([[p.delay1, p.count1], [p.delay2, p.count2], [p.delay3, p.count3]] as const).map(([d, n]) => [pitch(d, bits[0] ?? 0), n * (72 + d)]) }, render: play(renderOrgan, p) });
  return {
    gist: 'three organ notes', steps,
    tries: [
      { text: 'Open more pipes. Set “Voices” to 15 to add two deeper copies.', set: { voices: p.voices === 15 ? 31 : 15 } },
      { text: 'Write your own tune. Move the three “delay” sliders. Smaller is higher.', set: { delay1: 90, delay2: 60, delay3: 36 } },
    ],
  };
};

export const explainDrone: Explain<DroneParams> = (p, clock) => {
  const ticks = 2 * (9 + 122 * p.delay);
  const breath = (2 * Math.max(1, p.high - p.low) * ticks) / clock;
  return {
    gist: 'a deep hum that breathes in and out',
    steps: [
      { title: 'Start with two numbers', text: `Send the speaker a high number, then a low one, ${hz(clock / ticks)}. That’s a very low hum. You may need headphones to hear it well.`, picture: { close: ticks * 4 }, render: steady(ticks) },
      { title: 'Squeeze it', text: 'Bring the out and the in closer together with the slider. Smaller pushes make a softer hum.', ...dial('Squeeze', 0, 120, 40, (v) => ({ note: v > 100 ? 'almost nothing' : `${Math.round((100 * (255 - 2 * v)) / 255)}% of the push is left`, picture: { close: ticks * 4 }, render: loop([[255 - v, ticks / 2], [v, ticks / 2]], 1.2) })) },
      { title: 'Let it breathe', text: `Now let the program do it. Bring the out and the in slowly closer together, until they almost meet and the hum almost disappears. Then pull them apart again. One breath takes ${seconds(breath)}, and it never stops until the game says so.`, picture: 'whole', render: play(renderDrone, p) },
    ],
    tries: [
      { text: 'Make it buzz. Bring “Delay” down to 40, which also makes it breathe faster.', set: { delay: p.delay === 40 ? 80 : 40 } },
      { text: 'Take a deeper breath. Bring “Loudest level” down to 0.', set: { low: p.low ? 0 : 60 } },
    ],
  };
};

export const explainStatic: Explain<StaticParams> = (p) => {
  const loud = p.pattern.length ? p.pattern.reduce((best, v) => (Math.abs(v - 127) > Math.abs(best - 127) ? v : best)) : 0;
  return {
    gist: 'bursts of random crackle',
    steps: [
      { title: 'Flip at random times', text: 'Send the speaker a high number, wait for a random time, flip to a low one, and wait for a new random time. With no steady beat there’s no note, only crackle, like a radio between stations.', picture: 'whole', render: play(renderStatic, { ...p, pattern: [loud, loud, loud] }, 0.8) },
      { title: 'Change the size of the push', text: 'Big pushes are loud and small ones are soft. Try some with the slider.', ...dial('Size of each push', 1, 127, 60, (v) => ({ note: v > 90 ? 'loud' : v > 30 ? 'medium' : 'quiet', picture: 'whole', render: play(renderStatic, { ...p, pattern: [127 - v, 127 - v, 127 - v] }, 0.8) })) },
      { title: 'Change the volume in bursts', text: `Now do it in ${some(p.pattern.length, 'burst')}, ${count(p.flips)} flips each. Every burst has its own size of push, big for loud and small for quiet. ${p.pattern.some((v) => Math.abs(v - 127) < 3) ? 'Some pushes are so small that the burst is silent.' : 'It crackles, dips and crackles again.'}`, picture: 'whole', render: play(renderStatic, p) },
    ],
    tries: [
      { text: 'Make a different storm. Change “Random seed”.', set: { seed: p.seed === 4242 ? 999 : 4242 } },
      { text: 'Hurry it along. Bring “Flips” down to 10.', set: { flips: p.flips === 10 ? 25 : 10 } },
    ],
  };
};
