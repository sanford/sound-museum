import {
  renderBellow, renderFanfare, renderScreech, renderSkid, WALSH, type BellowParams, type FanfareParams, type ScreechParams, type SkidParams,
} from '../engines/walsh.ts';
import { count, hz, loop, play, rough, seconds, some, times, type Explain } from './kit.ts';

/** One cycle of a mix of up-and-down patterns. */
const mix = (functions: number[], amounts: number[], delay: number): [number, number][] => Array.from({ length: 16 }, (_, i) => [128 + functions.reduce((sum, f, h) => sum + (f & (0x8000 >> i) ? -1 : 1) * (amounts[h] ?? 0), 0), 6 * delay]);
const PATTERNS = 'This wave is built from simple patterns that only know two places, up and down. They’re called Walsh functions. Add a few together, some strong and some weak, and you can build a wave of any shape. It’s like building a curve out of plastic bricks.';

export const explainScreech: Explain<ScreechParams> = (p, clock) => {
  const pitch = clock / (96 * p.delay);
  return {
    gist: 'a wave that keeps changing shape while it shakes and falls',
    how: 'Eight simple up-and-down patterns are stacked into one wave. They swell and drain while the pitch slides and shakes.',
    steps: [
      { title: 'Start with bricks', text: `${PATTERNS} Here’s one of the eight on its own.`, picture: { close: 96 * p.delay * 3 }, render: loop(mix([WALSH[5]], [90], p.delay)) },
      { title: 'Swell and drain', text: `Grow all eight patterns together, then drain them away one at a time, the brightest first. The note stays at ${rough(pitch)} waves a second, but its tone won’t sit still. It goes from thin to harsh to hollow.`, picture: 'whole', render: play(renderScreech, { ...p, rise: 0, hold: 0, fall: 0, fall2: 0, depth: 0 }) },
      { title: 'Now move the pitch', text: `${p.rise ? 'Swoop up to the note and hold it. Then let' : 'Let'} the pitch slide down while it shakes, ${times(p.shakes + p.shakes2)} in all. Real screams do both of these things at once: the pitch shakes and the tone changes. That’s why this one sounds alive.`, picture: 'whole', render: play(renderScreech, p) },
    ],
    tries: [
      { text: 'Rattle its bones. Raise “Shake depth” to 8.', set: { depth: p.depth === 8 ? 4 : 8 } },
      { text: 'Make a bigger beast. Raise “Starting delay” to 110.', set: { delay: p.delay === 110 ? 80 : 110 } },
    ],
  };
};

export const explainSkid: Explain<SkidParams> = (p, clock) => ({
  gist: 'a squeak that shakes as it climbs',
  steps: [
    { title: 'Start with bricks', text: `${PATTERNS} This wave uses only two of them, and plays ${hz(clock / (96 * p.delay))}.`, picture: { close: 96 * p.delay * 3 }, render: loop(mix([WALSH[4], WALSH[5]], [p.fifth, p.sixth], p.delay)) },
    { title: p.stutters > 1 ? `Squeak ${times(p.stutters)}` : 'Squeak', text: `Wobble the pitch, then give it a quick yank upward. That’s one squeak.${p.stutters > 1 ? ` Do it ${times(p.stutters)} and it sounds like rubber catching and slipping on the floor.` : ''}`, picture: 'whole', render: play(renderSkid, { ...p, shakes: 0 }) },
    { title: 'Screech to a halt', text: `Finish with ${some(p.shakes, 'fast shake')} while the pitch climbs. Things that grip and slip, like sneakers on a gym floor or tires on a road, squeal in much the same way.`, picture: 'whole', render: play(renderSkid, p) },
  ],
  tries: [
    { text: 'Skid for longer. Raise “Shakes” to 50.', set: { shakes: p.shakes === 50 ? 30 : 50 } },
    { text: 'Change the bricks. Set “Fifth function” to 0, then try the sixth.', set: { fifth: p.fifth ? 0 : 60 } },
  ],
});

export const explainFanfare: Explain<FanfareParams> = (p, clock) => {
  const long = seconds(renderFanfare(p, 30 * clock).length / clock);
  return {
    gist: 'one wavering note whose tone keeps changing',
    steps: [
      { title: 'Start with a pattern', text: `This wave goes up, down, then up again, and plays ${hz(clock / (96 * p.delay))}. The program can add other up-and-down patterns to it later, like stacking bricks.`, picture: { close: 96 * p.delay * 3 }, render: play(renderFanfare, { ...p, waver: 0, rounds: 0 }, 1) },
      { title: 'Make it waver', text: `Bend the pitch away and back, ${times(p.wavers)}. Singers do this to make a long note feel alive. It’s called vibrato.`, picture: 'whole', render: play(renderFanfare, { ...p, rounds: 0 }) },
      { title: 'Churn the tone', text: `While that goes on, a second little program keeps adding and taking away patterns, ${times(p.rounds)}. The note stays put, but the tone keeps bubbling for ${long}. All that life comes from a single note.`, picture: 'whole', render: play(renderFanfare, p) },
    ],
    tries: [
      { text: 'Make the note seasick. Raise “Waver width” to 16.', set: { width: p.width === 16 ? 24 : 16 } },
      { text: 'Stop the bubbling. Set “Rounds” to 0.', set: { rounds: p.rounds ? 0 : 31 } },
    ],
  };
};

export const explainBellow: Explain<BellowParams> = (p, clock) => ({
  gist: 'a rough wave that climbs, falls and heaves',
  steps: [
    { title: 'Start with a rough wave', text: `The program stacks a few simple up-and-down patterns into one lopsided wave. It plays ${hz(clock / (96 * p.delay))}, slow enough to sound like a growl.`, picture: { close: 96 * p.delay * 3 }, render: play(renderBellow, { ...p, slide: 0, heave: 0 }) },
    { title: 'Open the throat', text: 'Slide the pitch up, then let it fall back. Almost every animal that roars does this, and so do you when you yell.', picture: 'whole', render: play(renderBellow, { ...p, heave: 0 }) },
    { title: 'Heave!', text: `Move the whole wave up a bit at a time, then back down, ${count(p.passes)} pushes each way. When a number goes past 255, the biggest there is, it rolls around to 0, which tears the wave open. That’s where the rasp comes from.`, picture: 'whole', render: play(renderBellow, p) },
  ],
  tries: [
    { text: 'Roar for longer. Raise “Slide length” to 50, and bring “Slide” down to 200.', set: { width: p.width === 50 ? 40 : 50, slide: 200 } },
    { text: 'Calm it down. Set “Heave” to 0 and the rasp goes away.', set: { heave: p.heave ? 0 : 16 } },
  ],
});
