import {
  renderBleeps, renderBuzz, renderClicks, renderDrop, renderHum, renderSiren, renderStairs, renderStorm, renderTrio,
  type BleepsParams, type BuzzParams, type ClicksParams, type DropParams, type HumParams, type SirenParams, type StairsParams, type StormParams, type TrioParams,
} from '../engines/robot.ts';
import { LASER, renderBurst } from '../engines/noise.ts';
import { byHand, count, dial, hz, loop, movement, play, rough, seconds, some, steady, times, type Explain, type Note, type Step, type Try } from './kit.ts';

const SQUARE = 'Send the speaker a high number, then a low one, and do it again';

export const explainSiren: Explain<SirenParams> = (p, clock) => {
  const ticks = (delay: number) => 2 * (30 + 6 * delay);
  const delays: number[] = [];
  const down = p.to < p.from;
  for (let d = p.from; delays.length < 256; d += down ? -p.step : p.step) { if (delays.length && (down ? d <= p.to : d >= p.to)) break; delays.push(d); }
  const pitches = delays.map((d) => clock / ticks(d));
  const move = movement(pitches);
  const long = delays.reduce((sum, d) => sum + ticks(d) * p.cycles, 0) / clock;
  const rounds = p.fade ? Math.min(p.repeats, Math.floor((p.level - 128) / p.fade) + 1) : p.repeats;
  const steps: Step[] = [
    { title: 'Start with two numbers', text: `${SQUARE}, ${hz(pitches[0])}. ${pitches[0] > 8000 ? 'That’s so high that many grown-ups can hardly hear it.' : 'Your ear joins the pushes into one buzzy note.'}`, picture: { close: ticks(p.from) * 3 }, render: steady(ticks(p.from)) },
    byHand(`Each step of the slider makes the waves a little ${down ? 'quicker' : 'slower'}. Where does it stop being a buzz and start to sound like something else?`, pitches, (v) => steady(clock / v), clock),
    { title: down ? 'Slide up' : 'Slide down', text: `Now let the program do it. Make each wave a little ${down ? 'quicker' : 'slower'} than the last, so the pitch ${move.verb}. There are ${some(delays.length, 'little step')}, and each one lasts for ${some(p.cycles, 'wave')}. Together they take ${seconds(long)}, so it sounds like one smooth slide.${delays.slice(1).some((d) => d <= 5) ? ' Listen closely at the high end: a slip in the old program makes a few of the steps stumble.' : ''}`, picture: { pitch: delays.map((d): Note => [clock / ticks(d), ticks(d) * p.cycles]) }, render: play(renderSiren, { ...p, repeats: 1, back: 0 }) },
  ];
  if (rounds > 1 || p.back) steps.push({
    title: p.back ? 'There and back again' : p.fade ? 'Echo it' : 'Say it again',
    text: `${p.back ? 'Slide back to where it started, then go again' : 'Jump back to the start and slide again'}, ${times(rounds)} in all.${p.fade ? ' Each slide pushes the speaker a little less far, so it fades like an echo in a tunnel.' : ''}${p.back ? ' Up and down, over and over: that’s a siren.' : ''}`,
    picture: 'whole', render: play(renderSiren, p),
  });
  else steps[steps.length - 1].render = play(renderSiren, p);
  return {
    gist: `a square wave sliding ${down ? 'up' : 'down'}${p.back ? ' and back' : ''}${rounds > 1 ? `, ${times(rounds)}` : ''}`,
    how: `The program flips between two numbers, and each wave is a little ${down ? 'quicker' : 'slower'} than the last.`, steps,
    tries: [
      { text: 'Turn it around. Swap the starting and ending delays.', set: { from: p.to, to: p.from } },
      { text: 'Hear the steps. Raise “Step” to 24 and “Cycles per step” to 12, and the smooth slide becomes a staircase.', set: { step: 24, cycles: 12 } },
    ],
  };
};

export const explainBleeps: Explain<BleepsParams> = (p, clock) => {
  const ticks = (delay: number) => 2 * (30 + 6 * delay);
  const high = clock / ticks(p.lowest), low = clock / ticks(p.lowest + p.range);
  return {
    gist: `${count(p.count)} beeps at random pitches`,
    steps: [
      { title: 'Start with one beep', text: `${SQUARE}, ${count(p.cycles)} times in a row. That’s one short, buzzy beep.`, picture: 'whole', render: play(renderBleeps, { ...p, count: 1 }) },
      { title: 'Roll the dice', text: `Now pick a new pitch at random for every beep, somewhere between ${rough(low)} and ${rough(high)} waves a second. There’s no tune in the program. Your brain tries to find one anyway!`, picture: 'whole', render: play(renderBleeps, { ...p, count: Math.min(p.count, 8) }) },
      { title: `Keep going for ${count(p.count)} beeps`, text: `Every beep gets the same number of waves, so high beeps are over sooner than low ones. That gives it a jumpy rhythm nobody had to write. Movies used sounds like this for a computer “thinking”.`, picture: 'whole', render: play(renderBleeps, p) },
    ],
    tries: [
      { text: 'Get a different tune. Change “Random seed”, the number the dice start from.', set: { seed: (p.seed + 77) & 255 } },
      { text: 'Make it think harder. Bring “Cycles per beep” down to 20.', set: { cycles: p.cycles === 20 ? 40 : 20 } },
    ],
  };
};

export const explainDrop: Explain<DropParams> = (p, clock) => {
  const ticks = (delay: number) => 36 * delay + 45;
  const delays: number[] = [];
  for (let d = p.from; d < 256; d += p.step) delays.push(d);
  const each = p.hold * 18;
  return {
    gist: 'a square wave stepping down in pitch',
    steps: [
      { title: 'Start with two numbers', text: `${SQUARE}, ${hz(clock / ticks(p.from))}. Your ear joins the pushes into one buzzy note.`, picture: { close: ticks(p.from) * 3 }, render: steady(ticks(p.from)) },
      byHand('Each step of the slider makes the waves a little longer. Longer waves are lower notes.', delays.map((d) => clock / ticks(d)), (v) => steady(clock / v), clock),
      { title: 'Walk down the stairs', text: `Now let the program do it, one step at a time, for ${some(delays.length, 'step')}. The pitch ${movement(delays.map((d) => clock / ticks(d))).verb}. Each step gets the same time, about ${rough((each / clock) * 1000)} thousandths of a second. High notes fit lots of waves into that time and low ones only a few.${each < 3 * ticks(delays[delays.length - 1]) ? ` By the end there’s only room for a wave or two, so you start to hear the steps themselves, ticking by ${hz(clock / each)}.` : ''}`, picture: { pitch: delays.map((d): Note => [clock / ticks(d), each]) }, render: play(renderDrop, p) },
    ],
    tries: [
      { text: 'Hear every stair. Raise “Time per step” to 4,000 and “Delay change” to 20.', set: { hold: 4000, step: 20 } },
      { text: 'Start from the basement. Raise “Starting delay” to 100.', set: { from: p.from === 100 ? 150 : 100 } },
    ],
  };
};

export const explainBuzz: Explain<BuzzParams> = (p, clock) => {
  const ticks = (gap: number) => 33 + 8 * (gap + p.width);
  const steps: Step[] = [{ title: 'Start with a slow buzz', text: `Push the speaker out and hold it there, then let it back in for just a moment. That happens ${hz(clock / ticks(p.gap))}. It’s so slow that you can almost feel the separate bumps.`, picture: { close: ticks(p.gap) * 4 }, render: play(renderBuzz, { ...p, growth: 0 }, 2) }];
  if (p.growth) steps.push({ title: 'Let it drift apart', text: `After every bump, make the gap a tiny bit longer. The change is far too small to notice, but it adds up: the buzz slowly sinks, and the tone keeps shifting as the gap grows.`, picture: 'whole', render: play(renderBuzz, p) });
  else steps[0].render = play(renderBuzz, p);
  return {
    gist: 'a slow buzz that sinks as it goes',
    how: 'The speaker is pushed out and held, then let back in for just a moment. The gaps get a tiny bit longer every time.', steps,
    tries: [
      { text: 'Turn the buzz into a bee. Bring “Pulse width” down to 200.', set: { width: p.width === 200 ? 100 : 200 } },
      { text: 'Make it run down quickly. Raise “Gap growth” to 40.', set: { growth: p.growth === 40 ? 20 : 40 } },
    ],
  };
};

export const explainClicks: Explain<ClicksParams> = (p, clock) => {
  const ticks = (delay: number) => 98 * (delay || 256) + 26;
  const notes = p.pattern.map((d, i): Note => [clock / ticks(d), ticks(d) * (p.counts[i] ?? 1)]);
  const middle = p.pattern[p.pattern.length >> 1] ?? 8;
  const total = notes.reduce((sum, [, t]) => sum + t, 0) / clock;
  return {
    gist: 'a quick chirp falling through a list of pitches',
    steps: [
      { title: 'Start with two numbers', text: `${SQUARE}. This is one of the pitches in the middle of the sound, held long enough to hear it: ${hz(clock / ticks(middle))}.`, picture: { close: ticks(middle) * 3 }, render: loop([[p.level, ticks(middle) / 2], [0, ticks(middle) / 2]]) },
      byHand('The program has a list of pitches. Step through it with the slider.', notes.map(([v]) => v), (v) => loop([[p.level, clock / v / 2], [0, clock / v / 2]]), clock),
      { title: 'Race through the list', text: `Now run through a list of ${some(p.pattern.length, 'pitch', 'pitches')}, giving each only a few waves. The pitch ${movement(notes.map(([v]) => v)).verb}, all in ${seconds(total)}. That’s quicker than the blink of an eye, so you hear a single “pew”.`, picture: { pitch: notes }, render: play(renderClicks, p) },
    ],
    tries: p.pattern.length > 1 ? [{ text: 'Play it backward. Turn the list around and the “pew” becomes a “wip”.', set: { pattern: [...p.pattern].reverse() } }] : [],
  };
};

export const explainStairs: Explain<StairsParams> = (p, clock) => {
  const cycle = (delay: number): [number, number][] => Array.from({ length: 16 }, (_, k) => [k < 8 ? k * 32 : (15 - k) * 32, k === 7 ? 29 + 20 * delay : k === 15 ? 57 + 20 * delay : 11]);
  const ticks = (delay: number) => 240 + 40 * delay;
  // Follow the pitch as the original does, one group of sixteen waves at a time
  const notes: Note[] = [];
  let place = p.delay * 256, speed = p.speed;
  for (const [change, target] of [[p.rise, p.turn], [p.fall, p.end]]) do {
    for (let i = 0; i < 16; i++) { const d = (place >> 8) || 256; notes.push([clock / ticks(d), ticks(d)]); place = (place + speed) & 0xffff; }
    speed += change;
  } while (speed < target && notes.length < 8000);
  return {
    gist: 'a wave that swoops up and falls away',
    how: 'The pitch moves like a ball thrown straight up. It rushes upward, slows down, hangs at the top, then falls faster and faster.',
    steps: [
      { title: 'Start with a tiny staircase', text: `This wave climbs eight stairs, waits at the top, comes back down and waits at the bottom. Going around ${hz(clock / ticks(p.delay))}, it makes a deep, gritty note.`, picture: { close: ticks(p.delay) * 3 }, render: loop(cycle(p.delay)) },
      { title: 'Throw it like a ball', text: 'The pitch moves the way a ball does when you throw it straight up. It starts with a big push, rushes upward, slows down, hangs at the top, then falls back faster and faster. The program has a number for speed, and keeps nudging it toward falling, just as gravity would.', picture: { pitch: notes }, render: play(renderStairs, p) },
    ],
    tries: [
      { text: 'Turn up the gravity. Raise “Second slow-down” to 8.', set: { fall: p.fall === 8 ? 16 : 8 } },
      { text: 'Throw it more gently. Set “Starting speed” to -160.', set: { speed: p.speed === -160 ? -240 : -160 } },
    ],
  };
};

export const explainHum: Explain<HumParams> = (p, clock) => {
  const tick = 48 + 6 * p.delay;
  const pitch = (speed: number) => ((clock / tick) * speed) / 256;
  const speeds = Array.from({ length: Math.max(1, p.from - p.to) }, (_, i) => p.from - i);
  const long = speeds.length * p.count * tick;
  return {
    gist: 'a wave that slowly slides down',
    how: 'The program hops through a list of numbers that make a wave. The hops get smaller, so each trip through the list takes longer.',
    steps: [
      { title: 'Start with one tiny wave', text: `This shape is a list of ${count(p.wave.length)} numbers. The program hops through the list and sends one number to the speaker at each hop. Big hops get through the list quickly. Here it goes around ${hz(pitch(p.from))}.`, picture: { close: (clock / pitch(p.from)) * 6 }, render: play(renderHum, { ...p, to: p.from - 1, count: Math.round((0.8 * clock) / tick) }) },
      { title: 'Change the hops', text: 'Make the hops smaller with the slider. More of the numbers get their turn, so the wave gets smoother, and it takes longer to get around.', ...dial('Size of each hop', Math.min(p.from, p.to + 1), Math.max(p.from, p.to + 1), Math.round((p.from + p.to + 1) / 2), (v) => ({ note: `${rough(pitch(v))} waves a second`, picture: { close: (clock / pitch(p.from)) * 6 }, render: play(renderHum, { ...p, from: v, to: v - 1, count: Math.round((0.8 * clock) / tick) }) })) },
      { title: 'Take smaller hops', text: `Now let the program do it. Little by little, the hops get smaller. It takes longer to get around the list, so the pitch falls from ${rough(pitch(p.from))} to ${rough(pitch(speeds[speeds.length - 1]))} waves a second in ${seconds(long / clock)}. Big hops skip most of the numbers, so the wave starts out rough and gets smoother as it sinks.`, picture: { pitch: speeds.map((v): Note => [pitch(v), p.count * tick]) }, render: play(renderHum, p) },
    ],
    tries: [
      { text: 'Slide all the way down. Set “Ending speed” to 0.', set: { to: p.to ? 0 : 60 } },
      { text: 'Make it a quick “bwoop”. Bring “Samples per step” down to 20.', set: { count: p.count === 20 ? 60 : 20 } },
    ],
  };
};

export const explainTrio: Explain<TrioParams> = (p, clock) => {
  const size = (level: number) => Math.min(level & 255, 256 - (level & 255));
  const waves = ([1, 2, 3] as const).map((n) => ({ n, level: p[`level${n}`], slide: p[`slide${n}`], every: p[`every${n}`] })).filter((w) => size(w.level) >= 8);
  const only = (keep: number[]): TrioParams => ({ ...p, noiseLevel: 0, level1: keep.includes(1) ? p.level1 : 0, level2: keep.includes(2) ? p.level2 : 0, level3: keep.includes(3) ? p.level3 : 0 });
  const noisy = p.noiseLevel > 0 && p.noiseDelay > 0;
  const fades = p.noiseDelay > 0;
  const does = (w: (typeof waves)[number]) => {
    const step = w.slide > 127 ? w.slide - 256 : w.slide;
    if (!step) return 'stays at one pitch';
    if (Math.abs(step) >= 64) return 'jumps to a new pitch at every turn, so quickly that it sounds like a rough buzz';
    return `slides ${step > 0 ? 'down' : 'up'}`;
  };
  const steps: Step[] = [];
  // One wave on its own needs a simpler place to start
  if (waves.length === 1 && !noisy && !fades && p[`slide${waves[0].n}`]) steps.push({
    title: 'Start with two numbers', text: `${SQUARE}, always at the same speed. Your ear joins the pushes into one steady note. That’s a square wave.`,
    picture: { close: clock * 0.02 }, render: play(renderTrio, { ...only([waves[0].n]), [`slide${waves[0].n}`]: 0 }, 0.8),
  });
  if (waves.length) steps.push({ title: steps.length ? 'Move the pitch' : 'Start with one wave', text: steps.length ? `Now let the program take the turns. This wave ${does(waves[0])}.` : `${SQUARE}. That’s a square wave, and this one ${does(waves[0])}.`, picture: 'whole', render: play(renderTrio, only([waves[0].n]), 6) });
  if (waves.length === 2 && !noisy) steps.push({ title: 'Meet the other wave', text: `Here’s another square wave on its own. This one ${does(waves[1])}.`, picture: 'whole', render: play(renderTrio, only([waves[1].n]), 6) });
  if (waves.length > 1) steps.push({ title: waves.length > 2 ? 'Add two more' : noisy ? 'Add a second' : 'Play them together', text: `${waves.length === 2 && !noisy ? 'Now play them together.' : `Now add another square wave that ${waves.slice(1).map(does).join(', and one that ')}.`} The program adds the numbers together, so one speaker plays them all at once. When two pitches are close together, they drift in and out of step, and you hear new, pulsing patterns.`, picture: 'whole', render: play(renderTrio, only(waves.map((w) => w.n)), 6) });
  if (noisy) steps.push({
    title: waves.length ? 'Pour noise on top' : 'Start with random numbers',
    text: `${waves.length ? 'Add a random number to each push. Random numbers have no pattern, so your ear hears a hiss mixed in.' : 'Send the speaker one random number after another. There’s no pattern to find, so your ear hears rough noise.'}${p.jitter ? ' The program also waits a random time before each one, which makes it crumbly.' : ''}`,
    picture: { close: clock * 0.02 }, render: play(renderTrio, { ...p, fadeEvery: 255, firstSlide: [...p.firstSlide.slice(0, 3), 0] }, 0.5),
  });
  if (waves.length === 1 && !noisy && !fades && p[`slide${waves[0].n}`]) {
    const { n, slide } = waves[0];
    const first = p[`delay${n}`];
    steps.splice(1, 0, {
      title: 'Take one turn', text: 'After a few waves, the program changes the wait between them, and the pitch jumps. Take the turns yourself with the slider.',
      ...dial('Turns', 0, 12, 1, (v) => ({ note: v ? `after ${some(v, 'turn')}` : 'where it starts', picture: { close: clock * 0.02 }, render: play(renderTrio, { ...only([n]), [`slide${n}`]: 0, [`delay${n}`]: ((first + v * slide) & 255) || 1 }, 0.8) })),
    });
  }
  const long = renderTrio(p, 30 * clock);
  if (fades && noisy) {
    const loud = steps[steps.length - 1].render;
    steps.push({
      title: 'Halve it by hand', text: 'Now cut every push in half. And in half again. Each step of the slider halves what is left.',
      ...dial('Times halved', 0, 7, 1, (n) => ({
        note: n ? `pushes 1/${2 ** n} as big` : 'full size', picture: { close: clock * 0.02 },
        render: (max: number, c: number) => { const s = loud(max, c); return { ...s, values: s.values.map((v) => v / 2 ** n) }; },
      })),
    });
  }
  if (fades) steps.push({ title: 'Cut it in half, again and again', text: `Now let the program do it. Every ${count(p.fadeEvery)} random numbers, the program cuts the volume in half. Then half of that, and half again, until there’s nothing left${long.truncated ? '' : `, ${seconds(long.length / clock)} after it began`}. Halving a number is one of the few things the game’s little sound computer can do in a flash.`, picture: 'whole', render: play(renderTrio, p) });
  else if (steps.length) steps[steps.length - 1] = { ...steps[steps.length - 1], text: `${steps[steps.length - 1].text}${long.truncated ? '' : ` It stops after ${seconds(long.length / clock)}, when the slide reaches its last pitch.`}`, render: play(renderTrio, p) };
  else steps.push({ title: 'Almost nothing', text: 'With these settings, there’s nothing loud enough to hear.', picture: 'whole', render: play(renderTrio, p) });
  const tries: Try[] = [];
  if (waves.length > 1) tries.push({ text: `Listen to one wave alone. Set “Wave ${waves[1].n} level” to 0.`, set: { [`level${waves[1].n}`]: 0 } });
  if (noisy && waves.length) tries.push({ text: 'Dry it off. Set “Noise level” to 0 and only the buzz is left.', set: { noiseLevel: 0 } });
  if (noisy) tries.push({ text: 'Make it bigger and rougher. Raise “Noise delay” to 100.', set: { noiseDelay: p.noiseDelay === 100 ? 60 : 100 } });
  if (!tries.length || tries.length < 2 && !noisy) tries.push({ text: 'Send it somewhere new. Change “Wave 1 slide” by a few and see where it goes.', set: { slide1: p.slide1 > 0 ? p.slide1 - 3 || 4 : p.slide1 + 3 } });
  const gist = [waves.length ? some(waves.length, 'square wave') : '', noisy ? 'noise' : ''].filter(Boolean).join(' and ') || 'near silence';
  return { gist: `${gist}${fades ? ', fading by half again and again' : ''}`, how: waves.length + (noisy ? 1 : 0) > 1 ? 'The program adds them together, so one speaker plays them all at once.' : undefined, steps, tries };
};

export const explainStorm: Explain<StormParams> = (p) => ({
  gist: 'noise that swells and fades, with a whistling tone inside',
  steps: [
    { title: 'Start by flipping a coin', text: 'Imagine flipping a coin, thousands of times a second. Heads, push the speaker out. Tails, let it rest. You hear a hiss.', picture: { close: 60 * 57 }, render: play(renderBurst, { ...LASER, startDelay: 1, delayStep: 0, fade: 0, seed: 77 }, 0.6) },
    { title: 'Make some wind', text: `Let the pushes grow bit by bit, then shrink away again, and it sounds like a gust of wind passing over.`, picture: 'whole', render: play(renderStorm, { ...p, swoops: [[0, 0, 0, 20, 1]] }) },
    { title: 'Hide a whistle in it', text: `The program watches how loud the wind is. When it reaches certain levels, a gliding note starts up. There are ${some(p.swoops.length, 'glide')} waiting. Most climb, and a few fall. It’s one speaker and one computer, but it sounds like a whole storm.`, picture: 'whole', render: play(renderStorm, p) },
  ],
  tries: [
    { text: 'Make a longer storm. Raise “Time per level” to 120.', set: { interval: p.interval === 120 ? 200 : 120 } },
    { text: 'Let the storm hit all at once. Raise “Swell” to 32.', set: { swell: p.swell === 32 ? 16 : 32 } },
  ],
});
