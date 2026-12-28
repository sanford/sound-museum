import {
  CHIP_CLOCK, CHIP_WAVES, Chip, effectFrames, FRAME, hzOf, renderEffect, renderMunch, renderWilt, wiltFall, wiltPop,
  type EffectParams, type MunchParams, type WiltParams,
} from '../engines/pacman.ts';
import type { DacStream } from '../engines/types.ts';
import { clampTo, count, dial, hz, play, rough, seconds, some, times, type Explain, type Note, type Step } from './kit.ts';

/** Read a wave at one speed. */
const hold = (wave: number[], move: number, loud = 12, long = 0.8) => (max: number): DacStream => {
  const chip = new Chip(Math.min(max, long * CHIP_CLOCK));
  while (chip.frame(wave, move, loud)) { /* until time is up */ }
  return chip.dac.finish(false);
};
const time = (n: number) => seconds((n * FRAME) / CHIP_CLOCK);
const NAMES: [keyof typeof CHIP_WAVES, string][] = [
  ['smooth', 'smooth, like a flute'], ['bumpy', 'bumpy'], ['hills', 'two hills in one wave'], ['jagged', 'jagged and bright'],
  ['shiver', 'a shiver that dies down'], ['buzz', 'a buzz that swells'], ['triangle', 'a plain triangle'],
];
const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Every sound here starts the same way: a chip reads a short wave. `low` and `high` are pitches, before the octave is added. */
function start(wave: number[], pitch: number, low: number, high: number, octave: number, clock: number): Step[] {
  const middle = Math.max(1, pitch), move = (v: number) => v << octave, close = { close: (clock / hzOf(move(middle), clock)) * 3 };
  const own = NAMES.findIndex(([key]) => same(CHIP_WAVES[key], wave)) + 1;
  const lo = Math.max(1, Math.min(low, high)), hi = Math.max(lo + 1, low, high), mid = clampTo((lo + hi) / 2, lo, hi);
  return [
    {
      title: 'Let a chip read a wave', text: `Pac-Man has a sound chip. It keeps a list of 32 numbers, each from 0 to 15, that draw one wave. The chip reads the list from start to end, again and again, without any help. Here it does that ${hz(hzOf(move(middle), clock))}.`,
      picture: close, render: hold(wave, move(middle)),
    },
    {
      title: 'Pick another wave', text: 'The chip has eight waves to choose from, and Pac-Man’s sound effects use seven of them. Move the slider and the note stays just as high. Only its tone changes. It’s like playing the same note on another instrument.',
      ...dial('Wave', 1, NAMES.length, own || 1, (n) => ({ note: `${NAMES[n - 1][1]}${n === own ? ', the one in this sound' : ''}`, picture: close, render: hold(CHIP_WAVES[NAMES[n - 1][0]], move(middle)) })),
    },
    {
      title: 'Take bigger steps', text: 'The chip moves along the wave 96,000 times a second. The program tells it how far to move each time. Move farther, and it gets to the end sooner, so the note is higher.',
      ...dial('Pitch', lo, hi, mid, (v) => ({ note: `${rough(hzOf(move(v), clock))} waves a second`, picture: { close: (clock / hzOf(move(mid), clock)) * 4 }, render: hold(wave, move(v)) })),
    },
  ];
}

const notes = (list: Iterable<[pitch: number, loud: number]>, octave: number, clock: number): Note[] => Array.from(list, ([pitch, loud]) => [loud ? hzOf(pitch << octave, clock) : 0, FRAME]);
const CHANGE = 'Sixty times a second, the program gives the chip a new pitch';

export const explainEffect: Explain<EffectParams> = (p, clock) => {
  const all = [...effectFrames(p)], pitches = all.map(([v]) => v), lowest = Math.min(...pitches), highest = Math.max(...pitches);
  const one: EffectParams = { ...p, slides: 1 }, long = all.length, up = p.step > 0;
  const [first, waves, bigger] = start(p.wave, pitches[pitches.length >> 1], lowest === highest ? lowest / 2 : lowest, lowest === highest ? highest * 2 : highest, p.octave, clock);
  const steps: Step[] = [first, waves, bigger];
  const whole = { picture: { pitch: notes(all, p.octave, clock) }, render: play(renderEffect, p) };
  const slide = `${CHANGE}, ${count(Math.abs(p.step))} ${up ? 'higher' : 'lower'} than the last.`;
  if (!p.step) {
    if (p.slides > 1) steps.push({ title: p.fade ? 'Let it fade' : 'Play it once', text: p.fade ? 'Play one note, and turn it down a little 60 times a second. It rings like a small bell.' : `Play one note for ${time(p.frames)}.`, picture: 'whole', render: play(renderEffect, one) });
    steps.push({ title: p.slides > 1 ? `Do it ${times(p.slides)}` : 'Play it', text: p.slides > 1 ? `Jump back to full loudness and let it fade again, ${times(p.slides)} in all. It’s over in ${time(long)}.` : `It lasts ${time(long)}.`, ...whole, picture: 'whole' });
  } else if (p.slides === 1) {
    steps.push({ title: 'Slide it', text: `${slide} It goes ${up ? 'up' : 'down'} from ${rough(whole.picture.pitch[0][0])} to ${rough(whole.picture.pitch[long - 1][0])} waves a second in ${time(long)}.`, ...whole });
  } else {
    steps.push({ title: `Slide it ${up ? 'up' : 'down'}`, text: `${slide} After ${time(p.frames)} it stops.`, picture: { pitch: notes(effectFrames(one), p.octave, clock) }, render: play(renderEffect, one) });
    const moved = p.climb ? ` Each time, it starts a little ${p.climb > 0 ? 'higher' : 'lower'}.` : '';
    steps.push(p.slides === 2
      ? { title: p.turn ? 'Turn around' : 'Do it twice', text: `${p.turn ? `Now slide straight back ${up ? 'down' : 'up'} again.` : 'Jump back to the start and slide again.'}${moved} The whole sound is over in ${time(long)}.`, ...whole }
      : { title: p.turn ? 'Turn around, again and again' : 'Jump back, again and again', text: `${p.turn ? `Slide back ${up ? 'down' : 'up'}, then ${up ? 'up' : 'down'} again, and keep going. It sounds like a siren.` : `Jump back to the start and slide again. Each slide takes ${time(p.frames)}, so your ear hears a quick, bubbling warble.`}${moved} We play ${some(p.slides, 'slide')}, but you can add more.`, ...whole });
  }
  return {
    gist: p.step ? (p.slides > 2 ? 'a note that slides over and over' : p.slides === 2 && p.turn ? `a quick slide ${up ? 'up' : 'down'} and back` : `one slide ${up ? 'up' : 'down'}`) : 'a bell that rings again and again',
    steps,
    tries: [
      { text: 'Drop it an octave. Bring “Octave” down by one.', set: { octave: p.octave > 4 ? p.octave - 1 : 5 } },
      p.step ? { text: `Make the slides longer. Set “Slide length” to ${p.frames === 30 ? 20 : 30}.`, set: { frames: p.frames === 30 ? 20 : 30 } }
        : { text: `${p.frames > 8 ? 'Ring it faster' : 'Let each ring last'}. Set “Slide length” to ${p.frames > 8 ? 6 : 20}, the time each ring gets.`, set: { frames: p.frames > 8 ? 6 : 20 } },
    ],
  };
};

export const explainMunch: Explain<MunchParams> = (p, clock) => {
  const slide = (down: boolean): [number, number][] => Array.from({ length: p.frames }, (_, i) => [((down ? p.high : p.low) + (down ? -1 : 1) * p.step * (i + 1)) & 255, p.loud]);
  const up = slide(false), down = slide(true), every = [...up, ...down].map(([v]) => v);
  const whole: Note[] = Array.from({ length: p.bites }, (_, i): Note[] => [...notes(i % 2 ? down : up, p.octave, clock), ...(i < p.bites - 1 && p.gap ? [[0, p.gap * FRAME] as Note] : [])]).flat();
  const down1: EffectParams = { wave: p.wave, pitch: p.high, octave: p.octave, step: -p.step, frames: p.frames + 1, slides: 1, turn: 0, climb: 0, loud: p.loud, fade: 0, louder: 0 };
  return {
    gist: 'quick slides that take turns, one up and one down',
    steps: [
      ...start(p.wave, every[every.length >> 1], Math.min(...every), Math.max(...every), p.octave, clock),
      { title: '“Wa”: slide it up', text: `${CHANGE}, a little higher than the last. After ${some(p.frames, 'step')} it stops. That’s the first dot, and it takes ${time(p.frames)}.`, picture: { pitch: notes(up, p.octave, clock) }, render: play(renderMunch, { ...p, bites: 1 }) },
      { title: '“Ka”: slide it down', text: 'For the next dot, start high and slide down.', picture: { pitch: notes(down, p.octave, clock) }, render: play(renderEffect, down1) },
      { title: 'Take turns', text: 'Up for one dot, down for the next, with a tiny rest in between. In the game, each dot Pac-Man eats starts the next slide. So you play this sound yourself, just by moving.', picture: { pitch: whole }, render: play(renderMunch, p) },
    ],
    tries: [
      { text: 'Eat faster. Bring “Rest” down to 1.', set: { gap: p.gap === 1 ? 0 : 1 } },
      { text: 'Turn both slides around. Set “Low pitch” to 9 and “High pitch” to 40.', set: { low: 9, high: 40 } },
    ],
  };
};

export const explainWilt: Explain<WiltParams> = (p, clock) => {
  const fall = Array.from(effectFrames({ ...wiltFall(p), slides: 1000 })).slice(0, p.length), pop = [...effectFrames(wiltPop(p))];
  const pitches = fall.map(([v]) => v), once = Math.min(p.length, p.frames * 2 - 1);
  const pops: Note[] = Array.from({ length: p.pops }, (_, i): Note[] => [...(i ? [[0, FRAME] as Note] : []), ...notes(pop, 11, clock)]).flat();
  return {
    gist: 'a wobble that sinks and gets quieter, then a few pops',
    steps: [
      ...start(p.wave, p.pitch, Math.min(...pitches), Math.max(...pitches), 8, clock),
      { title: 'Wobble once', text: `${CHANGE}. It goes down for ${some(p.frames - 1, 'step')}, then back up.`, picture: { pitch: notes(fall.slice(0, once), 8, clock) }, render: play(renderWilt, { ...p, length: once, pops: 0 }) },
      { title: 'Let it sink', text: `Do that again and again. ${p.sink ? 'Start each wobble a little lower' : 'Start each wobble at the same pitch'}${p.softer ? ' and a little quieter' : ''}, as Pac-Man folds up. In the game this lasts ${time(p.length)}.`, picture: { pitch: notes(fall, 8, clock) }, render: play(renderWilt, { ...p, pops: 0 }) },
      ...(p.pops ? [
        { title: 'Make a pop', text: `Now switch to the smooth wave and race up from the bottom to ${rough(pops[pop.length - 1][0])} waves a second, in only ${time(pop.length)}.`, picture: { pitch: notes(pop, 11, clock) }, render: play(renderEffect, wiltPop(p)) } satisfies Step,
        { title: 'Join them up', text: `Cut the wobble off and play the pop ${times(p.pops)}, just as Pac-Man bursts.`, picture: { pitch: [...notes(fall, 8, clock), ...pops] }, render: play(renderWilt, p) } satisfies Step,
      ] : []),
    ],
    tries: [
      { text: 'Make it go on and on. Set “Fall length” to 150.', set: { length: p.length === 150 ? 100 : 150 } },
      { text: 'Burst like a firework. Set “Pops” to 6.', set: { pops: p.pops === 6 ? 4 : 6 } },
    ],
  };
};
