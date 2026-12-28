import { Dac } from '../engines/dac.ts';
import { keepInRange, renderGWave, renderRetriggered, type GWaveParams, type RetriggerParams } from '../engines/gwave.ts';
import { count, dial, frames, hz, movement, play, rough, seconds, sixteenths, some, times, type Explain, type Note, type Step, type Try } from './kit.ts';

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
  if (new Set(wave).size === 2) return { name: 'a square wave', looks: 'a square wave, which uses only two numbers, one high and one low', sounds: 'Those sudden jumps give it a hard, buzzy sound.' };
  const jump = Math.max(...wave.map((v, i) => Math.abs(v - wave[(i + 1) % wave.length]))) / (high - low);
  if (jump < 0.15) return { name: 'a smooth wave', looks: 'a smooth curve that rolls up and down', sounds: 'Smooth curves sound soft and round, like a whistle.' };
  if (jump < 0.45) return { name: 'a chunky wave', looks: 'a curve drawn in big, chunky steps', sounds: 'The corners of the steps add a little buzz.' };
  return { name: 'a jagged wave', looks: 'a jagged line full of sudden jumps', sounds: 'The more sudden the jumps, the harsher it sounds.' };
}

/** True if taking this many sixteenths away sends some of the numbers below zero. */
const wraps = (wave: number[], sixteenths: number) => wave.some((v) => v - sixteenths * (v >> 4) < 0);
const ROLL = 'The little computer that makes the game’s sounds only has the numbers 0 to 255. Take 1 away from 0 and it rolls around to 255, like a clock hand passing twelve. So any number shaved past 0 jumps up to the top, and the smooth shape shatters into something rougher.';

const SHAPING = 'Today this is called waveshaping: put every number in a wave through the same rule, and out comes a new shape with a new sound. This is a very simple kind. Guitar distortion pedals and synthesizers do it too, with other rules.';

export function shapes(p: GWaveParams): string {
  const n = p.wave.length;
  const look = shape(p.wave);
  return p.smooth
    ? `Everything grows out of one little wave. In the game it was a list of ${n} numbers. Here a formula draws it as an unbroken curve.`
    : `Everything grows out of one little wave: ${look.looks}. It’s just a list of ${n} numbers, and each number tells the speaker how far to push out.${n >= 32 ? ' Look closely: every tiny stair is one number.' : ''}`;
}

/** Seconds that one round of passes lasts. */
const renderLength = (p: GWaveParams, clock: number) => renderGWave({ ...p, sweepStep: 0, sweepCount: 1 }, 60 * clock).length / clock;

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
  // Steps about the shape show a single trip through the list, big enough to see every number, and loop it
  const one = { wave: cycleTicks(p, middle) };
  steps.push({
    title: 'Start with one tiny wave',
    text: `${shapes(p)} Play it over and over, ${hz(pitchOf(p, middle, clock))}, and the pushes blur together into a steady note. ${shape(p.wave).sounds}`,
    picture: one, render: play(renderGWave, held),
  });

  /** The wave after some sixteenths have been shaved off, with a few words on what is left of it. */
  const shaved = (sixteenths: number, from = 0) => {
    const range = (wave: number[]) => Math.max(...wave) - Math.min(...wave);
    const over = p.wave.filter((v) => v - sixteenths * (v >> 4) < 0).length;
    const left = Math.min(100, Math.round((100 * range(p.wave.map((v) => v - sixteenths * (v >> 4)))) / (range(p.wave.map((v) => v - from * (v >> 4))) || 1)));
    return {
      note: sixteenths === from ? 'the whole wave' : (sixteenths - from) % 256 === 0 ? 'the whole wave is back!' : over ? `${count(over)} of the ${p.wave.length} numbers ${over === 1 ? 'has' : 'have'} rolled over` : `${left}% of the wave is left`,
      picture: one, render: play(renderGWave, { ...held, preDecay: sixteenths }),
    };
  };
  const original = play(renderGWave, held);

  // 2. Fading so far before the start that the wave breaks. A gentle fade only makes it softer.
  if (smashed) steps.push({
    title: 'Break the wave',
    text: `Before it plays a note, this sound shaves ${some(p.preDecay, 'sliver')} off every number in the wave. Each sliver is a sixteenth of what the number started with. Move the slider and watch the green wave shrink inside the pink one. Then keep going! ${ROLL} ${SHAPING}`,
    ...dial('Slivers shaved off', 0, p.preDecay, 1, shaved), before: original,
  });

  // 3. The pitch pattern, slowed down if it is too quick to follow
  const quick = once < 0.3;
  const more = passes > 1 || all.length > 1;
  const list: GWaveParams = { ...plain, preDecay: p.preDecay };
  if (tune) {
    const waits = [Math.min(...p.pattern.map((d) => d || 256)), Math.max(...p.pattern.map((d) => d || 256))] as const;
    steps.push({
      title: 'Wait a little',
      text: 'How do you change the pitch? Wait a little between the numbers. A longer wait makes slower waves, and a lower note. Try it.',
      ...dial('Wait', waits[0], waits[1], Math.min(waits[1], Math.max(waits[0], middle || 256)), (d) => ({
        note: `${rough(pitchOf(p, d, clock))} waves a second`, picture: close,
        render: play(renderGWave, { ...list, pattern: [d & 255], cycles: Math.max(1, Math.round((0.8 * clock) / cycleTicks(p, d))) }),
      })),
    });
    const down = moves.shape === 'falls';
    const waves = `The program has a list of ${some(p.pattern.length, 'wait')}, and plays the wave ${times(p.cycles)} at each`;
    steps.push({
      title: moves.runs > 1 ? `Run ${down ? 'down' : 'up'}, again and again` : { falls: 'Slide it down', rises: 'Slide it up', jumps: 'Make it jump', turns: 'Bend it there and back', steady: '' }[moves.shape],
      text: `Now let the program do the waiting. ${waves.replace('The program', 'It')}. The pitch ${moves.verb}. ${quick
        ? `The whole list takes ${once < 0.0095 ? '' : 'only '}${seconds(once)}, far too quick to follow, so we’ve slowed it down for you here.`
        : `Going through the list takes ${seconds(once)}. Low notes last longer than high ones, because slow waves take more time.`}`,
      picture: { pitch: notes(p, clock, [p.pattern], 1) },
      render: play(renderGWave, quick ? { ...list, cycles: p.cycles * Math.max(2, Math.ceil(1 / Math.max(once, 0.004))) } : list),
    });
    if (quick && !more) steps.push({ title: 'Now at full speed', text: `Here’s the same list at its real speed, over in ${seconds(once)}. You can’t pick out the notes any more. Your ear squashes them together into one quick sound.`, picture: 'whole', render: play(renderGWave, p) });
  }

  // 4. Passes, each one fainter. If they are over in a flash, they are told as part of the next step.
  const thing = tune ? 'the whole list' : 'the wave';
  const broken = !smashed && p.echoDecay > 0 && wraps(p.wave, p.preDecay + (passes - 1) * p.echoDecay);
  const fades = `After each pass, the program shaves ${sixteenths(p.echoDecay)}${p.echoDecay % 16 === 0 ? '' : ' of the wave'} away. ${smashed ? 'That scrambles the broken wave a bit more each time.' : broken ? `At first that makes it quieter. ${ROLL}` : 'Each pass is a little quieter than the last, like an echo.'}`;
  const flash = passes > 1 && all.length > 1 && once * passes < 0.15;
  if (passes > 1 && !flash) {
    const each = `shaves ${sixteenths(p.echoDecay)}${p.echoDecay % 16 === 0 ? '' : ' of it'} away`;
    // 256 sixteenths take every number all the way around, back to where it started
    let around = 1;
    while (p.echoDecay && (around * p.echoDecay) % 256) around++;
    const early = !p.echoDecay || p.preDecay % p.echoDecay ? 0 : p.preDecay / p.echoDecay;
    const shaves = passes - 1 + early;
    const trips = p.echoDecay ? Math.floor(shaves / around) : 0;
    const breaks = Array.from({ length: passes }, (_, n) => n).find((n) => wraps(p.wave, p.preDecay + n * p.echoDecay)) ?? passes;
    if (p.echoDecay && !smashed) {
      // A first shave of the same size counts as one of these. Any other just makes the wave start out smaller.
      const base = early ? 0 : p.preDecay;
      const by = (n: number) => shaved(base + n * p.echoDecay, base);
      const whole = by(0).render;
      // How much one shave turns the sound down, in decibels. Few people notice less than one.
      const size = (sixteenths: number) => { const w = p.wave.map((v) => v - sixteenths * (v >> 4)); return Math.max(...w) - Math.min(...w); };
      const quieter = 20 * Math.log10(size(base) / size(base + p.echoDecay));
      if (!tune) steps.push({
        title: 'Shave off one sliver', text: `After playing the wave, the program ${each}. The pink line is the wave before, and the green line is after. ${quieter < 1 ? 'The pushes are only a tiny bit smaller. Can you hear it? Most people can’t. But watch what happens when the shaves add up.' : 'The pushes are a little smaller, so it sounds a little quieter.'}`,
        picture: one, render: by(1).render, before: whole,
      });
      steps.push({
        title: tune ? 'Shave a little off' : 'Keep shaving',
        text: `${tune ? `Each time it gets to the end of the list, the program takes the wave and ${each}. Do it yourself with the slider.` : 'Now you do it. Every step of the slider shaves off one more sliver.'} The wave shrinks${broken ? ` until there’s hardly anything left. What do you think happens after ${some(breaks + early - 1, 'shave')}? Keep going and find out!${trips ? ' There’s a surprise at the very end.' : ''}` : ', and the sound gets quieter.'}`,
        ...dial('Times shaved', 0, Math.min(shaves, around), 1, by), before: whole,
      });
      if (broken) steps.push({
        title: 'Why did it break?', text: `Look at the wave a few shaves after it broke. ${ROLL}${trips ? ` After ${count(around)} shaves, every number has rolled all the way around to where it began, and the wave is whole again.` : ''} ${SHAPING}`,
        picture: one, render: by(Math.min(shaves, breaks + early + 2)).render, before: whole,
      });
    }
    const thinking = 27 + p.wave.length * (65 + 12 * p.echoDecay);
    const gap = p.echoDecay && thinking > passTicks * 0.3 ? ` Each shave takes the game’s little sound computer ${rough((thinking / clock) * 1000)} thousandths of a second to work out, and the speaker has to wait. Those gaps are part of the sound too.` : '';
    steps.push({
      title: broken ? 'Let it fall apart' : p.echoDecay ? 'Echo it' : 'Say it again',
      text: `${p.echoDecay && !smashed ? `Now let the program do it. Play ${thing}, shave, and play again, ${times(passes)} in a row${once * passes < 60 ? `, all in ${seconds(renderLength(p, clock))}` : ''}.` : `Now play ${thing} ${times(passes)}${quick && tune ? ', at full speed' : ''}.`} ${
        !p.echoDecay ? 'Nothing changes from one pass to the next, so the repeats run together into one sound.' : smashed ? fades : broken ? `First it fades, and then it breaks.${trips > 1 ? ` It breaks and mends, ${times(trips)} over.` : shaves === around ? ' On the very last pass, the wave is whole again.' : ''}` : 'Each pass is a little quieter than the last, like an echo.'}${gap}`,
      picture: 'whole', render: play(renderGWave, { ...p, sweepStep: 0, sweepCount: 1 }, all.length > 1 ? 8 : Infinity),
    });
  }

  // 5. Shifting the whole thing
  if (all.length > 1) {
    const up = p.sweepStep < 0;
    const lost = all.some((x) => x.length < p.pattern.length);
    // With no list to follow, take the first few shifts by hand
    if (!tune && passes === 1) steps.push({
      title: up ? 'Climb by hand' : 'Sink by hand',
      text: `To change the pitch, wait a little between the numbers. A ${up ? 'shorter wait makes quicker waves, and a higher' : 'longer wait makes slower waves, and a lower'} note. Each step of the slider ${up ? 'takes' : 'adds'} ${count(Math.abs(p.sweepStep))} ${up ? 'off' : 'to'} the wait.`,
      ...dial('Steps', 0, all.length - 1, Math.min(1, all.length - 1), (n) => ({
        note: `${rough(pitchOf(p, all[n][0], clock))} waves a second`, picture: close,
        render: play(renderGWave, { ...held, preDecay: p.preDecay, pattern: [all[n][0] & 255], cycles: Math.max(1, Math.round((0.8 * clock) / cycleTicks(p, all[n][0]))) }),
      })),
    });
    const start = tune || passes > 1 ? '' : ` It plays the wave ${times(p.cycles * p.pattern.length)}, which takes ${seconds(once)}.`;
    steps.push({
      title: up ? 'Climb, and climb again' : 'Sink, and sink again',
      text: `${start ? `Now let the program do it, and hurry.${start}` : `${flash ? `Play ${thing} ${times(passes)}, at full speed. ${p.echoDecay ? fades : ''}` : quick && tune && passes === 1 ? 'Play the list at full speed.' : ''}`} Then the program ${up ? 'takes' : 'adds'} ${count(Math.abs(p.sweepStep))} ${up ? 'off' : 'to'} every wait and goes again, a bit ${up ? 'higher' : 'lower'}. It goes round ${times(all.length)} in all.${lost ? ' A wait has to stay between 1 and 255, so along the way, notes whose wait goes past either end drop off the list.' : ''}${p.echoDecay && passes > 1 ? ' Each round begins with a fresh copy of the wave.' : ''}`.trim(),
      picture: { pitch: notes(p, clock, all, passes) }, render: play(renderGWave, p),
    });
  } else if (!tune && passes === 1) steps.push({ title: 'Keep it short', text: `The real sound plays the wave only ${times(p.cycles * p.pattern.length)}. It’s over in ${seconds(once)}.`, picture: 'whole', render: play(renderGWave, p) });
  const last = steps[steps.length - 1];
  last.render = play(renderGWave, p);
  if (p.preDecay && !smashed && !(passes > 1 && p.preDecay === p.echoDecay)) last.text += ` The program shaves ${sixteenths(p.preDecay)} off before it starts, so the whole sound is softer.`;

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
    how: `It’s a list of ${p.wave.length} numbers, played over and over. ${tune ? 'The program waits a different time between numbers for each note, which is what changes the pitch.' : 'Changing the wait between numbers changes the pitch.'}`,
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
      text: `Left alone, this sound would slide from ${rough(first)} to ${rough(last)} waves a second. But the game only lets it run for ${frames(p.slowFrames)} before starting it over. This is a single run. Blink and you miss it.`,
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
      { text: 'Can you catch each blip? Raise “Slow spacing” so the restarts are farther apart.', set: { slowFrames: 8, slowHits: Math.min(p.slowHits, 24), fastHits: 0 } },
      { text: `Can you make it ${up ? 'sink' : 'climb'}? Push “Pitch shift” to the other side of zero.`, set: { sweepStep: up ? 1 : -1 } },
    ],
  };
};
