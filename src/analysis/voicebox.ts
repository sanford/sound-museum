import { codeOf, gapFor, LOOP, NORMAL, randomSpeech, renderChatter, renderYell, speak, SPEECH, stepsFor, type ChatterParams, type Say, type YellParams } from '../engines/voicebox.ts';
import type { DacStream } from '../engines/types.ts';
import { count, dial, hz, play, rough, seconds, some, type Explain, type Note, type Step } from './kit.ts';

const say = (words: string, pitch = 1): Say[] => words.split(' ').map((w) => [codeOf(w), pitch]);
/** Say a list at a number of steps a second. */
const at = (list: Say[], steps: number, mouth = true, long = Infinity) => (max: number, clock: number): DacStream => speak(list, () => clock / steps, Math.min(max, long * clock), mouth);
/** Keep saying one speech sound. */
const hold = (name: string, steps: number, pitch = 1, mouth = true) => at(Array.from({ length: 40 }, () => [codeOf(name), pitch] as Say), steps, mouth, 0.8);
const close = (steps: number, pitch: number, clock: number) => ({ close: ((gapFor(pitch) * clock) / steps) * 4 });

/** Vowels in the order your mouth moves through them, from a wide smile to round lips. */
const VOWELS = ['E', 'I', 'EH', 'AE', 'AH', 'AW', 'O', 'OO', 'U'];
const example = (name: string) => SPEECH[codeOf(name)][1];

/** Every voice is built up the same way: a buzz, then a mouth to shape it. */
function start(steps: number, pitch: number, clock: number): Step[] {
  const near = close(steps, pitch, clock);
  return [
    {
      title: 'Start with a buzz', text: `Hum, and put a finger on your throat. You’ll feel a buzz. The voice chip starts with one too: puffs of air, ${hz(steps / gapFor(pitch))}. On their own they sound like a bee.`,
      picture: near, render: hold('AH', steps, pitch, false),
    },
    {
      title: 'Give it a mouth', text: 'Your mouth makes some pitches in the buzz ring out louder than others. Change its shape, and other pitches ring. That’s the only difference between “ee” and “ah”. The chip does it with filters, which are circuits that ring the same way. Move the slider to change the shape of its mouth.',
      ...dial('Mouth', 1, VOWELS.length, 5, (n) => ({ note: `the vowel in “${example(VOWELS[n - 1])}”`, picture: near, render: hold(VOWELS[n - 1], steps, pitch) })),
    },
  ];
}

export const explainChatter: Explain<ChatterParams> = (p, clock) => {
  const fast = stepsFor(p.speed), ratio = fast / NORMAL, long = renderChatter(p, 30 * clock, clock).length / clock;
  const change = Math.abs(ratio - 1) < 0.03 ? 'Here it runs at almost its normal speed.' : `Here the chip runs ${rough(ratio)} times as fast as normal, so the voice is ${ratio > 1 ? 'higher and quicker' : 'lower and slower'}.`;
  return {
    gist: 'a voice that sounds almost like words',
    how: 'A voice chip says speech sounds picked at random.',
    steps: [
      ...start(NORMAL, 1, clock),
      { title: 'Add a hiss', text: 'Say “sss”. There’s no buzz this time, only rushing air. The chip makes that with random noise, and shapes it too. Sounds like S, F and T come from hiss. Some, like Z, use the hiss and the buzz together.', picture: close(NORMAL, 1, clock), render: hold('S', NORMAL) },
      { title: 'Join sounds into a word', text: 'The chip knows 64 speech sounds. Give it a list, and it slides from each one to the next. We spelled this word ourselves. Can you hear “hello”?', picture: 'whole', render: at(say('H EH1 UH3 L O O1 U1 STOP'), NORMAL) },
      { title: 'Now pick them at random', text: `Making real words was hard, and they didn’t come out clearly. So the program sends the chip random numbers instead. Each one picks a speech sound and one of four pitches. Here are ${count(p.sounds)}, at the chip’s normal speed.`, picture: 'whole', render: at([...randomSpeech(p.sounds, p.seed)], NORMAL) },
      { title: `Run the chip ${ratio >= 1 ? 'faster' : 'slower'}`, text: `Everything in the chip follows one clock. Speed the clock up and the whole voice gets higher and quicker, like a recording played too fast. Slow it down and you get a giant. ${change} That’s how one chip plays several characters. It says ${some(p.sounds, 'speech sound')} in ${seconds(long)}.`, picture: 'whole', render: play(renderChatter, p) },
    ],
    tries: [
      { text: 'Swear about something else. Change “Random seed” to 7.', set: { seed: p.seed === 7 ? 8 : 7 } },
      { text: 'Turn into a giant. Set “Chip speed” all the way down.', set: { speed: p.speed === 64 ? 255 : 64 } },
    ],
  };
};

export const explainYell: Explain<YellParams> = (p, clock) => {
  const first = stepsFor(p.start), top = stepsFor(255), gap = gapFor(3), drawn: Note[] = [];
  const up = ((255 - p.start) * 256 * LOOP) / p.rise, down = ((255 - p.end) * 256 * LOOP) / p.sink;
  for (let i = 0; i < 12; i++) drawn.push([stepsFor(p.start + ((255 - p.start) * (i + 0.5)) / 12) / gap, up / 12]);
  for (let i = 0; i < 60; i++) drawn.push([stepsFor(255 - ((255 - p.end) * (i + 0.5)) / 60) / gap, down / 60]);
  const low = stepsFor(p.end) / gap;
  return {
    gist: 'one long “ohhh” that shoots up and then sinks',
    how: 'A voice chip holds one vowel while the program changes the chip’s speed.',
    steps: [
      ...start(first, 3, clock),
      { title: 'Hold one vowel', text: 'The program picks a single speech sound, the “o” in “aboard”, and doesn’t give the chip another. So the chip keeps on saying it.', picture: close(first, 3, clock), render: hold('O1', first, 3) },
      { title: 'Change the chip’s speed', text: 'Everything in the chip follows one clock. When the clock speeds up, the whole voice gets higher, and the mouth gets smaller too. Try it with the slider.', ...dial('Chip speed', 64, 255, 160, (v) => ({ note: `${rough(stepsFor(v) / gap)} puffs a second`, picture: close(stepsFor(160), 3, clock), render: hold('O1', stepsFor(v), 3) })) },
      { title: 'Shoot up, then sink', text: `The program turns the speed up a little at a time, until the voice reaches ${rough(top / gap)} puffs a second. Then it turns it down again, all the way to ${rough(low)}. The whole yell takes ${seconds((up + down) / clock)}.`, picture: { pitch: drawn }, render: play(renderYell, p) },
    ],
    tries: [
      { text: 'Fall off a much taller pyramid. Set “Sink” to 1.', set: { sink: p.sink === 1 ? 2 : 1 } },
      { text: 'Make it a shriek. Set “Starting speed” to 240.', set: { start: p.start === 240 ? 230 : 240 } },
    ],
  };
};
