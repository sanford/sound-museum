import { Dac } from '../engines/dac.ts';
import { keepInRange, renderGWave, renderRetriggered, type GWaveParams, type RetriggerParams } from '../engines/gwave.ts';
import { count, frames, hz, movement, play, rough, seconds, sixteenths, some, times, type Explain, type Note, type Step, type Try } from './kit.ts';

/** How many times a wave repeats inside its own list. Some hold two copies of the same shape. */
function copies(wave: number[]): number {
  for (let size = 1; size <= wave.length / 2; size++) if (wave.length % size === 0 && wave.every((v, i) => v === wave[i % size])) return wave.length / size;
  return 1;
}

/** Ticks to play the wave once at this delay, counting the pause before the next one. */
const cycleTicks = (p: GWaveParams, delay: number) => p.wave.length * (25 + (p.half ? 2 : 0) + 6 * (delay || 256)) + 49;
const pitchOf = (p: GWaveParams, delay: number, clock: number) => (clock * copies(p.wave)) / cycleTicks(p, delay);

/** The delays used in each round: the pattern, shifted further each time, without the notes that no longer fit. */
export function rounds(p: GWaveParams): number[][] {
  const all = [p.pattern];
  let first = 0, end = p.pattern.length, offset = 0, left = p.sweepCount;
  while (p.sweepStep && all.length < 256) {
    left = (left - 1) & 0xff;
    if (!left) break;
    offset = (offset + p.sweepStep) & 0xff;
    const total = offset > 0 && p.sweepStep < 0 ? offset - 256 : offset;
    const kept = keepInRange(new Dac(), p.pattern.slice(first, end), total);
    if (!kept) break;
    end = first + kept[1];
    first += kept[0];
    all.push(p.pattern.slice(first, end).map((d) => d + total));
  }
  return all;
}

const notes = (p: GWaveParams, clock: number, all: number[][], passes: number): Note[] => {
  const out: Note[] = [];
  let left = 30 * clock;
  const add = (hz: number, ticks: number) => { out.push([hz, ticks]); left -= ticks; };
  // The speaker waits while the program reshapes the wave, so those pauses are drawn as gaps.
  const reshape = (n: number) => (n ? 27 + p.wave.length * (65 + 12 * n) : 11);
  for (const [round, delays] of all.entries()) {
    if (round && p.echoDecay) add(0, 76 + 43 * p.wave.length + reshape(p.preDecay));
    for (let i = 0; i < passes; i++) {
      if (i || round) add(0, 55 + reshape(p.echoDecay));
      for (const d of delays) {
        add(pitchOf(p, d, clock), cycleTicks(p, d) * p.cycles);
        if (left < 0) return out;
      }
    }
  }
  return out;
};

function shape(wave: number[]): { name: string; looks: string; sounds: string } {
  const high = Math.max(...wave), low = Math.min(...wave);
  if (high === low) return { name: 'a flat line', looks: 'a flat line', sounds: 'A flat line makes no sound at all.' };
  if (new Set(wave).size === 2) return { name: 'a square wave', looks: 'a square wave, which only knows two places: out and in', sounds: 'Those sudden jumps give it a hard, buzzy sound.' };
  const jump = Math.max(...wave.map((v, i) => Math.abs(v - wave[(i + 1) % wave.length]))) / (high - low);
  if (jump < 0.15) return { name: 'a smooth wave', looks: 'a smooth curve that rolls up and down', sounds: 'Smooth curves sound soft and round, like a whistle.' };
  if (jump < 0.45) return { name: 'a chunky wave', looks: 'a curve drawn in big, chunky steps', sounds: 'The corners of the steps add a little buzz.' };
  return { name: 'a jagged wave', looks: 'a jagged line full of sudden jumps', sounds: 'The more sudden the jumps, the harsher it sounds.' };
}

/** True if taking this many sixteenths away sends some of the numbers below zero. */
const wraps = (wave: number[], sixteenths: number) => wave.some((v) => v - sixteenths * (v >> 4) < 0);
const ROLL = 'Some numbers drop below zero, and this old computer can’t count below zero. They roll around to the top instead, like a clock hand passing twelve, so the smooth shape shatters into something rougher.';

export function shapes(p: GWaveParams): string {
  const n = p.wave.length;
  const look = shape(p.wave);
  return p.smooth
    ? `Everything grows out of one little wave. In the game it was a list of ${n} numbers. Here a formula draws it as an unbroken curve.`
    : `Everything grows out of one little wave: ${look.looks}. It is just a list of ${n} numbers, and each number tells the speaker how far to push out.`;
}

export const explainWavetable: Explain<GWaveParams> = (p, clock) => {
  if (!p.wave.length || !p.pattern.length) return { gist: 'silence', steps: [], tries: [] };
  const plain: GWaveParams = { ...p, preDecay: 0, echoDecay: 0, echoes: 1, sweepStep: 0, sweepCount: 1 };
  const steps: Step[] = [];
  const passes = p.echoes || 256;
  const all = rounds(p);
  const pitches = p.pattern.map((d) => pitchOf(p, d, clock));
  const moves = movement(pitches);
  const tune = moves.shape !== 'steady';
  const passTicks = p.pattern.reduce((sum, d) => sum + cycleTicks(p, d) * p.cycles, 0);
  const once = passTicks / clock;
  const smashed = p.preDecay > 0 && wraps(p.wave, p.preDecay);

  // 1. The wave, held at a pitch from the middle of the list
  const middle = [...p.pattern].sort((a, b) => a - b)[p.pattern.length >> 1];
  const held: GWaveParams = { ...plain, pattern: [middle], cycles: Math.max(1, Math.round((0.8 * clock) / cycleTicks(p, middle))) };
  const close = { close: (cycleTicks(p, middle) * 3) / Math.min(2, copies(p.wave)) };
  steps.push({
    title: 'Start with one tiny wave',
    text: `${shapes(p)} Play it over and over, ${hz(pitchOf(p, middle, clock))}, and the pushes blur together into a steady note. ${shape(p.wave).sounds}`,
    picture: close, render: play(renderGWave, held),
  });

  // 2. Fading so far before the start that the wave breaks. A gentle fade only makes it softer.
  if (smashed) steps.push({
    title: 'Break the wave',
    text: `Before it starts, the program ${p.preDecay > 32 ? `takes the wave away from itself about ${times(Math.round(p.preDecay / 16))}` : 'takes a little more off every number than there is to take'}. ${ROLL}`,
    picture: close, render: play(renderGWave, { ...held, preDecay: p.preDecay }),
  });

  // 3. The pitch pattern, slowed down if it is too quick to follow
  const quick = once < 0.3;
  const more = passes > 1 || all.length > 1;
  const list: GWaveParams = { ...plain, preDecay: p.preDecay };
  if (tune) {
    const down = moves.shape === 'falls';
    const waves = `The program has a list of ${some(p.pattern.length, 'wait')}, and plays the wave ${times(p.cycles)} at each`;
    steps.push({
      title: moves.runs > 1 ? `Run ${down ? 'down' : 'up'}, again and again` : { falls: 'Slide it down', rises: 'Slide it up', jumps: 'Make it jump', turns: 'Bend it there and back', steady: '' }[moves.shape],
      text: `To change the pitch, wait a little between the numbers. A longer wait makes slower waves, and a lower note. ${waves}. The pitch ${moves.verb}. ${quick
        ? `The whole list takes ${once < 0.0095 ? '' : 'only '}${seconds(once)}, far too quick to follow, so we have slowed it down for you here.`
        : `Going through the list takes ${seconds(once)}. Low notes last longer than high ones, because slow waves take more time.`}`,
      picture: { pitch: notes(p, clock, [p.pattern], 1) },
      render: play(renderGWave, quick ? { ...list, cycles: p.cycles * Math.max(2, Math.ceil(1 / Math.max(once, 0.004))) } : list),
    });
    if (quick && !more) steps.push({ title: 'Now at full speed', text: `Here is the same list at its real speed, over in ${seconds(once)}. You can’t pick out the notes any more. Your ear squashes them together into one quick sound.`, picture: 'whole', render: play(renderGWave, p) });
  }

  // 4. Passes, each one fainter. If they are over in a flash, they are told as part of the next step.
  const thing = tune ? 'the whole list' : 'the wave';
  const broken = !smashed && p.echoDecay > 0 && wraps(p.wave, p.preDecay + (passes - 1) * p.echoDecay);
  const fades = `After each go, the program shaves ${sixteenths(p.echoDecay)}${p.echoDecay % 16 === 0 ? '' : ' of the wave'} away. ${smashed ? 'That scrambles the broken wave a bit more each time.' : broken ? `At first that makes it quieter. ${ROLL}` : 'Each go is a little quieter than the last, like an echo.'}`;
  const flash = passes > 1 && all.length > 1 && once * passes < 0.15;
  if (passes > 1 && !flash) {
    const thinking = 27 + p.wave.length * (65 + 12 * p.echoDecay);
    const gap = p.echoDecay && thinking > passTicks * 0.3 ? ` Working that out takes the little computer ${rough((thinking / clock) * 1000)} thousandths of a second every time, and the speaker has to wait. Those gaps are part of the sound too.` : '';
    steps.push({
      title: broken ? 'Let it fall apart' : p.echoDecay ? 'Echo it' : 'Say it again',
      text: `Now play ${thing} ${times(passes)}${quick && tune ? ', at full speed' : ''}. ${p.echoDecay ? fades : 'Nothing changes from one go to the next, so the repeats run together into one sound.'}${gap}`,
      picture: 'whole', render: play(renderGWave, { ...p, sweepStep: 0, sweepCount: 1 }, all.length > 1 ? 8 : Infinity),
    });
  }

  // 5. Shifting the whole thing
  if (all.length > 1) {
    const up = p.sweepStep < 0;
    const lost = all.some((x) => x.length < p.pattern.length);
    const start = tune || passes > 1 ? '' : ` It plays the wave ${times(p.cycles * p.pattern.length)}, which takes ${seconds(once)}.`;
    steps.push({
      title: up ? 'Climb, and climb again' : 'Sink, and sink again',
      text: `${start ? `The real sound hurries.${start}` : `${flash ? `Play ${thing} ${times(passes)}, at full speed. ${p.echoDecay ? fades : ''}` : quick && tune && passes === 1 ? 'Play the list at full speed.' : ''}`} Then the program ${up ? 'takes' : 'adds'} ${count(Math.abs(p.sweepStep))} ${up ? 'off' : 'to'} every wait and goes again, a bit ${up ? 'higher' : 'lower'}. It goes round ${times(all.length)} in all.${lost ? ' Along the way, notes that no longer fit drop off the list.' : ''}${p.echoDecay && passes > 1 ? ' Each round begins with a fresh copy of the wave.' : ''}`.trim(),
      picture: { pitch: notes(p, clock, all, passes) }, render: play(renderGWave, p),
    });
  } else if (!tune && passes === 1) steps.push({ title: 'Keep it short', text: `The real sound plays the wave only ${times(p.cycles * p.pattern.length)}. It is over in ${seconds(once)}.`, picture: 'whole', render: play(renderGWave, p) });
  steps[steps.length - 1].render = play(renderGWave, p);

  const tries: Try[] = [];
  const backward = [...p.pattern].reverse();
  if (tune && String(backward) !== String(p.pattern)) tries.push({ text: 'Can you play it backward? Turn the list of waits around, so what went down goes up.', set: { pattern: backward } });
  const slower = Math.min(32, p.cycles * 6);
  tries.push(slower > p.cycles
    ? { text: tune ? 'Can you hear the separate notes? Raise “Cycles per step” to stay on each one for longer.' : 'Can you stretch it? Raise “Cycles per step” so that each pitch lasts longer.', set: { cycles: slower } }
    : { text: 'What if it hurried? Lower “Cycles per step” to 1.', set: { cycles: 1 } });
  if (all.length === 1 && tune && once * passes < 2) tries.push({ text: 'Can you make it climb? Set “Pitch shift” to -2 and “Shift limit” to 10.', set: { sweepStep: -2, sweepCount: 10 } });

  const does = { falls: moves.runs > 1 ? 'that keeps running down' : 'that slides down', rises: moves.runs > 1 ? 'that keeps running up' : 'that slides up', jumps: 'that jumps between pitches', turns: 'that bends and turns back', steady: all.length > 1 ? (p.sweepStep < 0 ? 'that climbs' : 'that sinks') : 'at one pitch' }[moves.shape];
  const drift = tune && all.length > 1 ? (p.sweepStep < 0 ? ', higher each time' : ', lower each time') : '';
  return {
    gist: `${shape(p.wave).name} ${does}${passes > 1 && !drift ? `, ${times(passes)} over` : ''}${drift}`,
    how: `It is a list of ${p.wave.length} numbers, played over and over. ${tune ? 'The program waits a different time between numbers for each note, which is what changes the pitch.' : 'Changing the wait between numbers changes the pitch.'}`,
    steps, tries,
  };
};

export const explainRetriggered: Explain<RetriggerParams> = (p, clock) => {
  if (!p.wave.length || !p.pattern.length) return { gist: 'silence', steps: [], tries: [] };
  const up = p.sweepStep < 0;
  const hits = p.slowHits + p.fastHits;
  const first = pitchOf(p, p.pattern[0], clock), last = pitchOf(p, p.pattern[p.pattern.length - 1], clock);
  const middle = p.pattern[p.pattern.length >> 1];
  const plain: GWaveParams = { ...p, preDecay: 0, echoDecay: 0, echoes: 1, sweepStep: 0, sweepCount: 1 };
  const steps: Step[] = [
    {
      title: 'Start with one tiny wave', text: `${shapes(p)} Repeated ${hz(pitchOf(p, middle, clock))}, it makes a steady buzz.`,
      picture: { close: cycleTicks(p, middle) * 3 }, render: play(renderGWave, { ...plain, pattern: [middle], cycles: Math.round((0.8 * clock) / cycleTicks(p, middle)) }),
    },
    {
      title: 'Slide it, but not for long',
      text: `Left alone, this sound would slide from ${rough(first)} to ${rough(last)} waves a second. But the game only lets it run for ${frames(p.slowFrames)} before starting it over. This is one go. Blink and you miss it.`,
      picture: 'whole', render: play(renderRetriggered, { ...p, slowHits: 1, fastHits: 0 }),
    },
    {
      title: `Start it ${count(hits)} times`,
      text: `The game keeps hitting restart, ${times(hits)} in all.${p.fastHits && p.fastFrames !== p.slowFrames ? ` The first ${count(p.slowHits)} are ${frames(p.slowFrames)} apart, and the rest are ${frames(p.fastFrames)} apart.` : ''} ${p.sweepStep ? `Every restart begins a tiny bit ${up ? 'higher' : 'lower'}. All those little blips join up into one long, ${up ? 'rising' : 'sinking'} rush.` : 'They run together into one long buzz.'}`,
      picture: 'whole', render: play(renderRetriggered, p),
    },
  ];
  return {
    gist: `one short blip, restarted ${count(hits)} times`, steps,
    tries: [
      { text: 'Can you catch each blip? Raise “Slow spacing” so the restarts are further apart.', set: { slowFrames: 8, slowHits: Math.min(p.slowHits, 24), fastHits: 0 } },
      { text: `Can you make it ${up ? 'sink' : 'climb'}? Push “Pitch shift” to the other side of zero.`, set: { sweepStep: up ? 1 : -1 } },
    ],
  };
};
