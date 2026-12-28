import type { PulseParams } from '../engines/pulse.ts';
import { renderPulse } from '../engines/pulse.ts';
import { renderRiser, renderRisingSquare, renderScream, renderSquare, type RiserParams, type RisingSquareParams, type ScreamParams, type SquareParams } from '../engines/tones.ts';
import { byHand, clampTo, count, dial, frames, hz, movement, play, rough, seconds, some, steady, times, type Explain, type Note, type Step, type Try } from './kit.ts';

const SQUARE = 'The cone in a speaker glides in and out, and can stop anywhere on the way. But here the program sends it just two numbers, a high one and a low one. Go back and forth between them';

export const explainPulse: Explain<PulseParams> = (p, clock) => {
  const cycle = p.steps * (15 + 6 * p.delay) + 24;
  const length = (cycle * p.steps) / clock;
  return {
    gist: 'a steady note whose tone sweeps from thin to full and back',
    steps: [
      { title: 'Start with two numbers', text: `${SQUARE} ${hz(clock / cycle)} and you hear a steady, buzzy note. This is a square wave, with as much time high as low.`, picture: { close: cycle * 3 }, render: steady(cycle) },
      { title: 'Make it lopsided', text: 'Now spend much less time on one side than the other. The note is just as high, but it sounds thin and pinched, like someone talking through their nose.', picture: { close: cycle * 3 }, render: steady(cycle, 0.06) },
      {
        title: 'Move the flip', text: `Count ${count(p.steps)} ticks for each wave, and choose the tick where the number flips. The wave always takes the same time, so the note stays put. Only the tone changes. Where does it sound fullest?`,
        ...dial('Flip on tick', 1, Math.max(2, p.steps - 1), Math.max(1, Math.round(p.steps / 8)), (n) => ({ note: `${Math.round((100 * n) / p.steps)}% on one side`, picture: { close: cycle * 3 }, render: steady(cycle, n / p.steps) })),
      },
      { title: 'Slide from one side to the other', text: `Now let the program move the slider. In the first wave the flip comes right at the start. In the next it comes one tick later, and so on until it reaches the end. The tone goes from thin to full to thin again in ${seconds(length)}, and the pitch never moves.`, picture: 'whole', render: play(renderPulse, p) },
    ],
    tries: [
      { text: 'Slow the sweep down. Raise “Steps”, and listen for the tone filling out in the middle.', set: { steps: clampTo(p.steps * 2, 8, 256) === p.steps ? 64 : clampTo(p.steps * 2, 8, 256) } },
      { text: p.delay > 4 ? 'Speed it up. Bring “Delay” down to 3 for a higher, shorter sound.' : 'Slow it down. Raise “Delay” to 30.', set: { delay: p.delay > 4 ? 3 : 30 } },
    ],
  };
};

const pair = (first: number, second: number) => 14 * ((first || 256) + (second || 256)) + 22;

function sweeps(p: SquareParams): { sweep: [number, number][]; rounds: number } {
  const sweep: [number, number][] = [];
  let first = p.firstDelay, second = p.secondDelay;
  for (let i = 0; i < 256; i++) {
    sweep.push([first, second]);
    first = (first + p.firstStep) & 0xff;
    second = (second + p.secondStep) & 0xff;
    if (second === p.secondEnd) break;
  }
  let rounds = 1;
  if (p.restartStep) for (let start = (p.firstDelay + p.restartStep) & 0xff; start && rounds < 256; start = (start + p.restartStep) & 0xff) rounds++;
  return { sweep, rounds };
}

export const explainSquare: Explain<SquareParams> = (p, clock) => {
  const { sweep, rounds } = sweeps(p);
  const pitches = sweep.map(([a, b]) => clock / pair(a, b));
  const move = movement(pitches);
  const first = pair(p.firstDelay, p.secondDelay);
  const notes: Note[] = pitches.map((v) => [v, p.hold * 14]);
  const length = (sweep.length * (p.hold * 14 + 40)) / clock;
  const steps: Step[] = [
    { title: 'Start with two numbers', text: `${SQUARE} fast enough, and you hear a buzzy note. Here it happens ${hz(clock / first)}.`, picture: { close: first * 3 }, render: steady(first, (p.firstDelay || 256) / ((p.firstDelay || 256) + (p.secondDelay || 256))) },
  ];
  const lengthens = p.secondStep > 0;
  if (sweep.length > 1) steps.push({
    title: 'Move it by hand',
    text: `Each step of the slider makes ${p.firstStep ? 'the two halves of the wave longer or shorter' : `one half of the wave ${lengthens ? 'longer' : 'shorter'}`}. Watch the shape and listen to the pitch.`,
    ...dial('Step', 1, sweep.length, Math.min(2, sweep.length), (n) => {
      const [a, b] = sweep[n - 1];
      return { note: `${rough(pitches[n - 1])} waves a second`, picture: { close: first * 3 }, render: steady(pair(a, b), (a || 256) / ((a || 256) + (b || 256))) };
    }),
  }, {
    title: `Stretch ${p.firstStep ? 'both halves' : 'one half'}`,
    text: `Now let the program do it. Every so often it makes ${p.firstStep ? 'the two halves of the wave longer or shorter' : `one half of the wave a little ${lengthens ? 'longer' : 'shorter'} and leaves the other half alone`}. That changes the pitch and the tone together. In ${seconds(length)} the pitch ${move.verb}.`,
    picture: { pitch: notes }, render: play(renderSquare, { ...p, restartStep: 0 }),
  });
  if (rounds > 5) steps.push({
    title: 'Do it again, slightly changed',
    text: `Start the sweep over. This time, the half that stayed still is a tiny bit ${p.restartStep < 0 ? 'shorter' : 'longer'}, so everything is slightly ${p.restartStep < 0 ? 'higher' : 'lower'}. Here are the first few.`,
    picture: 'whole', render: play(renderSquare, p, length * 4),
  });
  if (rounds > 1) steps.push({
    title: `Do it ${times(rounds)}`,
    text: `${rounds > 5 ? 'Now keep going,' : 'Start the sweep again,'} ${times(rounds)} in all. Each time, the half that stayed still gets a tiny bit ${p.restartStep < 0 ? 'shorter' : 'longer'}, so each sweep starts slightly ${p.restartStep < 0 ? 'higher' : 'lower'} than the one before. The sweeps are so quick that you hear them as a flutter ${p.restartStep < 0 ? 'climbing' : 'sinking'}.`,
    picture: 'whole', render: play(renderSquare, p),
  });
  else steps[steps.length - 1].render = play(renderSquare, p);
  const tries: Try[] = [{ text: 'Hear the steps. Raise “Time per step” so each setting lasts longer.', set: { hold: clampTo(p.hold * 4, 32, 2048) === p.hold ? 256 : clampTo(p.hold * 4, 32, 2048) } }];
  tries.push(rounds > 1
    ? { text: 'Catch a single sweep. Set “Change per sweep” to 0.', set: { restartStep: 0 } }
    : { text: 'Send it round again. Set “Change per sweep” to -4 and it restarts, higher each time.', set: { restartStep: -4 } });
  return { gist: `a square wave that ${move.shape === 'rises' ? 'sweeps upward' : move.shape === 'falls' ? 'sweeps downward' : 'changes pitch'}${rounds > 1 ? `, ${times(rounds)} over` : ''}`, steps, tries };
};

export const explainRisingSquare: Explain<RisingSquareParams> = (p) => {
  const longer = Math.min(8, p.triggers);
  return {
    gist: `a short buzz, restarted ${times(p.triggers)}`,
    steps: [
      { title: 'Start with a short buzz', text: `${SQUARE} fast and you get a buzz. This one is lopsided: one side of each wave lasts much longer than the other. It only gets ${frames(p.frames)} before the game cuts it off.`, picture: 'whole', render: play(renderRisingSquare, { ...p, triggers: 1 }) },
      ...(p.triggers > longer ? [{ title: 'Start it again, a bit higher', text: `The game starts it over after ${frames(p.frames)}, again and again, and each restart makes the long side shorter. A shorter wave is a higher note. Here are the first ${count(longer)}.`, picture: 'whole' as const, render: play(renderRisingSquare, { ...p, triggers: longer }) }] : []),
      { title: `Climb all ${count(p.triggers)} steps`, text: `Keep going for ${some(p.triggers, 'start')}. The steps come so quickly that they feel like one long, urgent climb. Lots of games use rising notes to say “hurry up!”`, picture: 'whole', render: play(renderRisingSquare, p) },
    ],
    tries: [
      { text: 'Slow it down. Raise “Spacing” and count the steps.', set: { frames: p.frames < 12 ? 12 : 1 } },
      { text: 'Change the buzz. Set “Second half change” to 7 and listen to the inside of each step.', set: { secondStep: 7, frames: Math.max(p.frames, 6) } },
    ],
  };
};

export const explainRiser: Explain<RiserParams> = (p, clock) => {
  const start = (clock / 60) * (p.speed / 4096);
  return {
    gist: 'a wave that plays faster and faster',
    steps: [
      { title: 'Start with one tiny wave', text: `This shape is a list of ${p.wave.length} numbers, and each one tells the speaker how far to push out. The program runs through the list again and again, ${hz(start)}, which makes a steady note.`, picture: { close: (clock / start) * 3 }, render: play(renderRiser, { ...p, rise: 0 }, 0.8) },
      { title: 'Go faster', text: 'Take bigger and bigger hops through the list, and you get around it sooner. The note climbs, and the shape gets rougher as more numbers are skipped.', ...dial('Speed', 1, 16, 2, (v) => {
        const speed = Math.min(65535, p.speed * v);
        return { note: `${rough((clock / 60) * (speed / 4096))} waves a second`, picture: { close: (clock / start) * 3 }, render: play(renderRiser, { ...p, speed, rise: 0 }, 0.8) };
      }) },
      { title: 'Never stop speeding up', text: `Now let the program do it. After every sixteen waves, the program goes a tiny bit faster. And going faster means the next sixteen are over sooner, so the speeding up speeds up too! That’s why it creeps at first and then rockets away.${p.speed < 256 ? ' Near the end it moves so fast that it skips most of the list and trips over its own feet. You can hear strange new notes in the mess.' : ''}`, picture: 'whole', render: play(renderRiser, p) },
    ],
    tries: [
      { text: 'Launch it like a rocket. Raise “Rise” to 20.', set: { rise: p.rise === 20 ? 60 : 20 } },
      { text: 'Skip to the messy part. Set “Starting speed” to 3,000.', set: { speed: 3000, rise: 2 } },
    ],
  };
};

export const explainScream: Explain<ScreamParams> = (p, clock) => {
  const sample = 195;
  const pitch = (v: number) => (clock / sample) * (v / 256);
  const fall = (p.pitch * p.hold * sample) / clock;
  const steps: Step[] = [
    { title: 'Start with one voice', text: `${SQUARE} ${hz(pitch(p.pitch))} and you hear a hard, buzzy note.`, picture: { close: (clock / pitch(p.pitch)) * 3 }, render: steady(clock / pitch(p.pitch)) },
    byHand('Each step of the slider lowers the pitch a notch.', Array.from({ length: p.pitch }, (_, i) => pitch(p.pitch - i)), (v) => steady(clock / v), clock),
    { title: 'Let it fall', text: `Now let the program do it. Lower the pitch a notch, wait a moment, and do it again, all the way down to nothing. That takes ${seconds(fall)}. Our ears know this one: it’s what a yell sounds like as it drops away.`, picture: { pitch: Array.from({ length: p.pitch }, (_, i): Note => [pitch(p.pitch - i), p.hold * sample]) }, render: play(renderScream, { ...p, voices: 1 }) },
  ];
  if (p.voices > 1 && p.joinAt < p.pitch) steps.push(...(p.voices > 2 ? [{
    title: 'Add one echo',
    text: `When the first voice has fallen to ${rough(pitch(p.joinAt))} waves a second, a second voice starts up and follows it down, half as loud. Now there are two of them, a little apart, the way a shout comes back from a wall.`,
    picture: 'whole' as const, render: play(renderScream, { ...p, voices: 2 }),
  }] : []), {
    title: 'Add the rest',
    text: `${p.voices > 2 ? 'Each new voice sets off another behind it, half as loud again.' : `When the first voice has fallen to ${rough(pitch(p.joinAt))} waves a second, a second voice starts up and follows it down, half as loud.`} With up to ${count(p.voices)} voices falling one after another, it sounds as if the scream is bouncing off canyon walls.`,
    picture: 'whole', render: play(renderScream, p),
  });
  else steps[steps.length - 1].render = play(renderScream, p);
  return {
    gist: `a square wave sliding down${p.voices > 1 && p.joinAt < p.pitch ? ', with echoes' : ''}`, steps,
    tries: [
      { text: 'Fall from higher up. Raise “Starting pitch” to 120.', set: { pitch: p.pitch === 120 ? 90 : 120 } },
      { text: p.voices > 1 ? 'Take the canyon away. Set “Voices” to 1.' : 'Add a canyon. Set “Voices” to 4.', set: { voices: p.voices > 1 ? 1 : 4 } },
    ],
  };
};
