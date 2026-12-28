import {
  renderChime, renderHop, renderOctaves, renderPing, renderRide, renderScramble, renderSplat, renderSpring, renderSwoop, renderThwack, renderTwinkle, renderUnwind, renderWhistle, ROUGH_SINE, SINE,
  type ChimeParams, type HopParams, type OctavesParams, type PingParams, type RideParams, type ScrambleParams, type SplatParams, type SpringParams, type SwoopParams, type ThwackParams, type TwinkleParams, type UnwindParams, type WhistleParams,
} from '../engines/qbert.ts';
import type { DacStream } from '../engines/types.ts';
import { clampTo, count, dial, hz, play, rough, seconds, some, times, type Explain, type Note, type Step } from './kit.ts';

/** Walk along the stored wave with one stride, which is in 1/256ths of the 16-step wave or the 256-step one. */
const walk = (stride: number, ticks: number, long = 0.8, wave = SINE, change = (v: number, _at: number) => v) => (max: number, clock: number): DacStream => {
  const out: DacStream = { times: [], values: [], length: 0, truncated: false };
  const end = Math.min(max, long * clock), size = wave.length * 256;
  for (let place = 0; out.length < end; out.length += ticks) {
    place = (place + stride) % size;
    out.times.push(out.length);
    out.values.push(change(wave[place >> 8], place >> 8));
  }
  return out;
};
const half = (v: number) => v >> 1;
const ROUGH = 4096, FINE = 65536;
const length = (render: (max: number, clock: number) => DacStream, clock: number) => render(20 * clock, clock).length / clock;

/** Every sound here starts by walking along one stored wave. */
const start = (stride: number, ticks: number, clock: number, fine: boolean): Step => {
  const size = fine ? FINE : ROUGH, pitch = (clock * stride) / size / ticks;
  return {
    title: 'Walk along a wave', text: `The program keeps a list of ${fine ? 256 : 16} numbers that go smoothly up and down. It walks along the list, sends the speaker the number it lands on, and starts over at the end. Here the speaker moves out and in ${hz(pitch)}.`,
    picture: { close: (clock / pitch) * 3 }, render: walk(stride, ticks, 0.8, fine ? SINE : ROUGH_SINE, fine ? undefined : half),
  };
};
const strideDial = (text: string, low: number, high: number, ticks: number, clock: number, fine: boolean): Step => {
  const size = fine ? FINE : ROUGH, pitch = (s: number) => (clock * s) / size / ticks;
  const lo = Math.max(1, Math.min(low, high)), hi = Math.max(lo + 1, low, high), mid = clampTo((lo + hi) / 2, lo, hi);
  return {
    title: 'Take bigger strides', text,
    ...dial('Stride', lo, hi, mid, (s) => ({ note: `${rough(pitch(s))} waves a second`, picture: { close: (clock / pitch(mid)) * 4 }, render: walk(s, ticks, 0.8, fine ? SINE : ROUGH_SINE, fine ? undefined : half) })),
  };
};
const STRIDE = 'Skip some numbers with every step, and you get to the end of the wave sooner. The speaker moves out and in more often, so the note is higher. Try it with the slider.';
const BITS = 'To turn a number down, the program switches off some of its bits, the eight switches that hold each number. It’s quick, but it leaves rough edges on the wave, and you hear them as a buzz.';

export const explainHop: Explain<HopParams> = (p, clock) => {
  const ticks = 117 + 7 * Math.max(1, p.size - 1);
  return {
    gist: 'a wobbly “boing” that climbs and falls back',
    steps: [
      start(256, ticks, clock, false),
      strideDial(STRIDE, 40, 511, ticks, clock, false),
      { title: 'Climb and fall back', text: `Make the stride grow by ${count(p.climb)} at every step, and the pitch climbs. When the stride gets too big, the program loses part of the number, and the pitch falls back to the bottom. That happens again and again, which makes the wobble. It’s all over in ${seconds(length(play(renderHop, p), clock))}.`, picture: 'whole', render: play(renderHop, p) },
    ],
    tries: [
      { text: 'Hop like a bigger animal. Set “Size” to 9.', set: { size: p.size === 9 ? 5 : 9 } },
      { text: 'Make it bouncier. Set “Climb” to 12.', set: { climb: p.climb === 12 ? 6 : 12 } },
    ],
  };
};

export const explainSpring: Explain<SpringParams> = (p, clock) => {
  const ticks = 125, pitch = (clock * p.stride) / FINE / ticks, close = { close: (clock / pitch) * 4 };
  const cut = (at: number) => walk(p.stride, ticks, 0.8, SINE, (v) => (v >= at ? 127 : 0));
  return {
    gist: 'a thin, springy buzz',
    steps: [
      start(p.stride, ticks, clock, true),
      { title: 'Cut it in two', text: 'Now draw a line across the wave. Above the line, push the speaker out. Below it, let go. Only two numbers are left, and the smooth note turns into a buzz. Move the line with the slider.', ...dial('Line', 1, 250, 128, (at) => ({ note: `out for ${Math.round((100 * SINE.filter((v) => v >= at).length) / 256)}% of the time`, picture: close, render: cut(at) })) },
      { title: 'Let the line sink', text: `Start with the line near the bottom, at ${count(p.start)}, so the gaps are already narrow. Then let it sink. The gaps close up until they’re gone, and so is the sound. In the game this takes ${seconds(length(play(renderSpring, p), clock))}.`, picture: 'whole', render: play(renderSpring, p) },
    ],
    tries: [
      { text: 'Stretch the spring. Set “Squeeze” to 1.', set: { squeeze: p.squeeze === 1 ? 2 : 1 } },
      { text: 'Make a smaller snake. Set “Stride” to 9,000.', set: { stride: p.stride === 9000 ? 6000 : 9000 } },
    ],
  };
};

/** How the pitch of a sound moves, when its stride changes in a straight line. */
const slide = (from: number, to: number, change: number, ticks: number, clock: number, size: number): Note[] => {
  const steps = Math.max(1, Math.abs(to - from) / Math.max(change / 256, 1e-6)), parts = 24;
  return Array.from({ length: parts }, (_, i): Note => [(clock * Math.max(1, from + ((to - from) * i) / (parts - 1))) / size / ticks, (steps * ticks) / parts]);
};

export const explainSwoop: Explain<SwoopParams> = (p, clock) => {
  const ticks = 70;
  const down = slide(p.stride, Math.min(p.turn, p.stride), p.fall, ticks, clock, ROUGH), up = slide(Math.min(p.turn, p.stride), 255, p.rise, ticks, clock, ROUGH);
  return {
    gist: 'a note that dives and pops back up',
    steps: [
      start(Math.max(20, p.stride), ticks, clock, false),
      strideDial(STRIDE, Math.min(20, p.stride), Math.max(300, p.stride), ticks, clock, false),
      { title: 'Down, then up', text: `Shrink the stride a tiny bit at every step, and the pitch dives until it’s almost too low to hear. Then grow it again, ${p.rise > p.fall ? 'faster this time' : 'just the same way'}, and the pitch pops back up. The whole trip takes ${seconds(length(play(renderSwoop, p), clock))}.`, picture: { pitch: [...down, ...up] }, render: play(renderSwoop, p) },
    ],
    tries: [
      { text: 'Bounce something heavy. Set “Rise” to 16.', set: { rise: p.rise === 16 ? 30 : 16 } },
      { text: 'Drop it from higher up. Set “Starting stride” to 700.', set: { stride: p.stride === 700 ? 500 : 700 } },
    ],
  };
};

export const explainPing: Explain<PingParams> = (p, clock) => ({
  gist: 'a short note that bends upward',
  steps: [
    start(Math.max(20, p.stride), 75, clock, false),
    strideDial(STRIDE, p.stride, p.end, 75, clock, false),
    { title: 'Bend it', text: `Let the stride grow while the note plays, from ${count(p.stride)} to ${count(p.end)}. The note slides up like a question, and it’s gone in ${seconds(length(play(renderPing, p), clock))}.`, picture: { pitch: slide(p.stride, p.end, p.climb, 75, clock, ROUGH) }, render: play(renderPing, p) },
  ],
  tries: [{ text: 'Ask a longer question. Set “Climb” to 6.', set: { climb: p.climb === 6 ? 9 : 6 } }],
});

export const explainThwack: Explain<ThwackParams> = (p, clock) => {
  const first: ThwackParams = { ...p, end: 1 };
  return {
    gist: 'a tiny thwack',
    steps: [
      start(p.stride, 66, clock, true),
      { title: 'Let it fall', text: 'Shrink the stride at every step and the pitch slides down. If it kept on going, you’d hear a long “pew”.', picture: { pitch: slide(p.stride, 1, p.fall, 66, clock, FINE) }, render: play(renderThwack, first, 3) },
      { title: 'Stop almost at once', text: `But this sound stops when it has hardly begun, after ${seconds(length(play(renderThwack, p), clock))}. That’s only ${rough(renderThwack(p, clock).values.length)} numbers. Your ear has no time to hear a note, so you hear a thwack.`, picture: 'whole', render: play(renderThwack, p) },
    ],
    tries: [
      { text: 'Let it go on. Set “Last stride” to 300 and hear the rest of the slide.', set: { end: p.end === 300 ? 600 : 300, stride: Math.max(p.stride, 1000) } },
      { text: 'Make a sharper hit. Set “Starting stride” to 9,000 and “Last stride” to 8,800.', set: { stride: 9000, end: 8800, fall: p.stride === 9000 ? 400 : p.fall } },
    ],
  };
};

export const explainScramble: Explain<ScrambleParams> = (p, clock) => ({
  gist: 'hundreds of tiny notes, all scrambled',
  steps: [
    start(1500, 41, clock, true),
    { title: 'Pick random notes', text: 'Now let the program pick a random stride and a random length for each note, as if it threw dice. Before you can tell what one note was, the next one starts.', picture: 'whole', render: play(renderScramble, { ...p, notes: Math.min(p.notes, 256) , high: p.high }, 1) },
    { title: 'Hear one bit at a time', text: `Each number is held in eight bits. They’re worth 1, 2, 4 and so on up to 128, and the number is the sum of the ones that are switched on. ${BITS.replace(', the eight switches that hold each number', '')} Choose one bit with the slider, and hear the wave with all the others switched off.`, ...dial('Bit', 1, 8, 8, (b) => ({ note: `lets through ${2 ** (b - 1)}`, picture: { close: 41 * 130, loudest: true }, render: walk(1500, 41, 0.8, SINE, (v) => v & (2 ** (b - 1))) })) },
    { title: 'Count down', text: `Play ${some(p.notes, 'random note')} and count down as you go. Each note keeps only the bits that are also switched on in the count, so every one is mangled in its own way. The bits run out at the end, and the sound dies away.`, picture: 'whole', render: play(renderScramble, p) },
  ],
  tries: [
    { text: 'Scramble it a new way. Change “Random seed”.', set: { seed: p.seed === 4242 ? 999 : 4242 } },
    { text: 'Hear the big bits only. Set “Highest bits” to 7 for lower notes.', set: { high: p.high === 7 ? 3 : 7 } },
  ],
});

export const explainSplat: Explain<SplatParams> = (p, clock) => {
  const clicks = (pause: number) => (max: number, c: number): DacStream => {
    const out: DacStream = { times: [], values: [], length: 0, truncated: false };
    let state = p.seed;
    while (out.length < Math.min(max, 0.8 * c)) {
      state = (state * 1103515245 + 12345) % 2147483648;
      out.times.push(out.length); out.values.push((state >> 16) & 1 ? 255 - pause : 0); out.length += 82 + 7 * pause;
    }
    return out;
  };
  return {
    gist: 'a rough splat',
    steps: [
      { title: 'Flip a coin', text: 'The program flips a coin over and over. Heads, it pushes the speaker out. Tails, it lets go. Nobody knows what comes next, so you hear noise and no note.', picture: 'whole', render: clicks(40) },
      { title: 'Wait longer between flips', text: 'A short wait sounds like a hiss. A long one sounds like a crackle. Here, long waits also get softer clicks. Try it.', ...dial('Wait', 1, 220, 100, (w) => ({ note: w < 40 ? 'loud and hissy' : w < 130 ? 'rough' : 'soft and crackly', picture: 'whole', render: clicks(w) })) },
      { title: 'Jump all over the place', text: `Add ${count(p.leap * 2 + 1)} to the wait each time, and start again from the bottom when it goes past 255. The wait jumps from short to long and back, and lands on every number once. Loud, soft, hissy and crackly are all mixed up, in ${seconds(length(play(renderSplat, p), clock))}. Splat!`, picture: 'whole', render: play(renderSplat, p) },
    ],
    tries: [
      { text: 'Tidy it up. Set “Leap” to 0, and the wait simply grows from short to long.', set: { leap: p.leap ? 0 : 5 } },
      { text: 'Splat a new way. Change “Random seed”.', set: { seed: p.seed === 4242 ? 999 : 4242 } },
    ],
  };
};

export const explainWhistle: Explain<WhistleParams> = (p, clock) => {
  const pitch = (s: number) => (clock * s) / FINE / 102, last = Math.max(1, p.stride - (p.fall * p.count) / 256);
  return {
    gist: 'a long, falling whistle',
    steps: [
      start(p.stride, 102, clock, true),
      { title: 'Cut off the bottom', text: 'Next, the program flattens the bottom of the wave: any number below the line is lifted up to it. The smooth note gets an edge. Move the line with the slider.', ...dial('Line', 0, 240, Math.min(240, p.floor), (at) => ({ note: at < 30 ? 'smooth' : at < 170 ? 'a little edge' : 'thin and quiet', picture: { close: (clock / pitch(p.stride)) * 4 }, render: walk(p.stride, 102, 0.8, SINE, (v) => Math.max(at, v)) })) },
      { title: 'Fall', text: p.fall ? `Shrink the stride by a tiny amount at every step. The pitch sinks from ${rough(pitch(p.stride))} to ${rough(pitch(last))} waves a second, and it takes ${seconds(length(play(renderWhistle, p), clock))} to get there. It’s the sound of a cartoon character falling off a cliff.` : 'The stride never changes, so the note stays where it is.', picture: { pitch: slide(p.stride, last, Math.max(1, p.fall), 102, clock, FINE) }, render: play(renderWhistle, p) },
    ],
    tries: [
      { text: 'Fall down a deeper hole. Set “Fall” to 60.', set: { fall: p.fall === 60 ? 50 : 60 } },
      { text: 'Take the edge off. Set “Floor” to 0.', set: { floor: p.floor ? 0 : 120 } },
    ],
  };
};

export const explainChime: Explain<ChimeParams> = (p, clock) => {
  const pitch = (clock * p.stride) / FINE / 88, rings = Math.floor(255 / p.softer) + 1, close = { close: (clock / pitch) * 5 };
  const pulse = (part: number): Step['render'] => (max, c) => {
    const out: DacStream = { times: [], values: [], length: 0, truncated: false };
    for (let place = 0; out.length < Math.min(max, 0.8 * c); out.length += 88) { place = (place + p.stride) & 65535; out.times.push(out.length); out.values.push(place >= 65536 * (1 - part) ? 127 : 0); }
    return out;
  };
  return {
    gist: 'a bright bell that echoes',
    steps: [
      { title: 'Out and in', text: `Push the speaker out for part of each wave, and let go for the rest. Do that ${hz(pitch)}, and you hear a bright note.`, picture: close, render: pulse(0.5) },
      { title: 'Make the push shorter', text: 'The shorter the push, the thinner the note sounds. Try it with the slider.', ...dial('Out for', 5, 95, 50, (v) => ({ note: `${v}% of the time`, picture: close, render: pulse(v / 100) })) },
      { title: 'Let it ring', text: 'Fade the note away, like a bell after you hit it.', picture: 'whole', render: play(renderChime, { ...p, softer: 255 }) },
      { title: 'Ring it again', text: `Ring the bell ${times(rings)}, a bit softer every time, as if it echoed. All along, the push keeps getting shorter, so the echoes sound thinner as well.`, picture: 'whole', render: play(renderChime, p) },
    ],
    tries: [
      { text: 'Ring a deeper bell. Set “Stride” to 4,000.', set: { stride: p.stride === 4000 ? 6000 : 4000 } },
      { text: 'Let each ring last. Set “Fade” to 15.', set: { fade: p.fade === 15 ? 25 : 15 } },
    ],
  };
};

/** One climb, from a low stride to a high one. */
const climb = (by: number): Step['render'] => (max, clock) => {
  const out: DacStream = { times: [], values: [], length: 0, truncated: false };
  for (let stride = 0x200 * 256, place = 0; stride < 0x900 * 256 && out.length < max; stride += by, out.length += 96) {
    place = (place + (stride >> 8)) & 65535;
    out.times.push(out.length);
    out.values.push(half(SINE[place >> 8]));
  }
  return out;
};

export const explainRide: Explain<RideParams> = (p, clock) => {
  const pitch = (s: number) => (clock * s * 256) / FINE / 96;
  const from = (n: number) => (0x200 + n * p.low) >> 8, to = (n: number) => (0x800 + n * p.high) >> 8;
  let climbs = 0;
  while (to(climbs + 1) < p.top) climbs++;
  const notes: Note[] = [];
  for (let n = 1; n <= climbs; n++) {
    const lo = from(n), hi = to(n), ticks = (Math.max(0, hi - lo) * 65536 * 96) / p.climb;
    for (let i = 0; i < 6; i++) notes.push([pitch(lo + ((hi - lo) * i) / 5), ticks / 6]);
  }
  return {
    gist: 'a ride that keeps climbing',
    steps: [
      start(0x500, 96, clock, true),
      strideDial(STRIDE, 0x200, 0x1f00, 96, clock, true),
      { title: 'Climb', text: 'Let the stride grow a little at every step, and the pitch climbs like a slide whistle.', picture: { pitch: slide(0x200, 0x900, p.climb, 96, clock, FINE) }, render: climb(p.climb) },
      { title: 'Climb again, higher', text: `At the top, drop back down and climb again. Each climb starts a bit higher than the last and goes a bit farther. After ${some(climbs, 'climb')} and ${seconds(length(play(renderRide, p), clock))}, you’re at the top.`, picture: { pitch: notes }, render: play(renderRide, p) },
    ],
    tries: [
      { text: 'Take the express. Set “Climb” to 600.', set: { climb: p.climb === 600 ? 400 : 600 } },
      { text: p.top <= 14 ? 'Go higher. Set “Top” to 20.' : 'Take a short ride. Set “Top” to 14.', set: { top: p.top <= 14 ? 20 : 14 } },
    ],
  };
};

/** Before each note, the program counts down for a moment. */
const REST = 5490;
const pitched = (stride: number, clock: number) => (clock * stride) / ROUGH / 61;

export const explainTwinkle: Explain<TwinkleParams> = (p, clock) => {
  const order = Array.from({ length: 8 }, (_, i) => p.pattern[(i + 1) % 8 % p.pattern.length]);
  const rounds = Math.max(1, Math.ceil((p.last - p.fade) / p.hurry));
  const first: TwinkleParams = { ...p, last: p.fade + 1 };
  return {
    gist: 'a sparkling run of notes that speeds up',
    steps: [
      start(order[0], 61, clock, false),
      { title: 'Pluck it', text: `Fade each note away quickly, as if you plucked a string. ${BITS}`, ...dial('Fade', 10, 200, Math.min(200, p.fade), (v) => ({ note: v < 30 ? 'rings for a while' : v < 90 ? 'plucked' : 'a short tick', picture: 'whole', render: (max, c) => { let volume = 65535; return walk(order[0], 61, Math.min(2, (65535 / v) * 61 / c), ROUGH_SINE, (level) => { volume = Math.max(0, volume - v); return (level & (volume >> 8)) >> 1; })(max, c); } })) },
      { title: 'Play eight notes', text: 'Go through a list of eight strides, one for each note. Low and high notes take turns, and it sparkles.', picture: { pitch: order.map((s): Note => [pitched(s, clock), Math.floor(65535 / p.fade) * 61 + REST]) }, render: play(renderTwinkle, first) },
      { title: 'Go round and round, faster', text: `Play the eight notes again and again. Each time round, every note fades sooner, so the next one can start sooner. It goes round ${times(rounds)}, and it takes ${seconds(length(play(renderTwinkle, p), clock))}. In the game, the freeze ends long before that.`, picture: 'whole', render: play(renderTwinkle, p) },
    ],
    tries: [
      { text: 'Hurry up. Set “Hurry” to 16.', set: { hurry: p.hurry === 16 ? 10 : 16 } },
      { text: 'Let the notes ring. Set “Fade” to 15.', set: { fade: p.fade === 15 ? 22 : 15 } },
    ],
  };
};

export const explainUnwind: Explain<UnwindParams> = (p, clock) => {
  const notes: number[] = [];
  for (let base = p.stride; base - p.sink >= p.last && notes.length < 400; base -= p.sink) notes.push(base, (base - p.sink) >> 1);
  const pair = notes.slice(0, 2), list = notes.length ? notes : [p.stride];
  const one = (s: number): Step['render'] => walk(s, 61, 0.25, ROUGH_SINE, half);
  const two: Step['render'] = (max, c) => { const a = one(pair[0] ?? p.stride)(max, c), b = one(pair[1] ?? p.stride / 2)(max, c); return { times: [...a.times, ...b.times.map((t) => t + a.length)], values: [...a.values, ...b.values], length: a.length + b.length, truncated: false }; };
  return {
    gist: 'a tune winding down',
    steps: [
      start(p.stride, 61, clock, false),
      { title: 'Play it twice', text: 'Play a note, then one with half the stride. It moves the speaker half as often, and it sounds like the same note, only lower. Musicians call that an octave.', picture: { pitch: list.slice(0, 2).map((s): Note => [pitched(s, clock), 0.25 * clock]) }, render: two },
      { title: 'Sink', text: `Make the stride a little smaller for each pair and pluck every note. The pairs sink lower and lower, like a toy winding down. There are ${some(notes.length, 'note')} in ${seconds(length(play(renderUnwind, p), clock))}.`, picture: { pitch: list.map((s): Note => [pitched(Math.max(1, s), clock), Math.floor(65535 / p.fade) * 61 + REST]) }, render: play(renderUnwind, p) },
    ],
    tries: [
      { text: 'Wind down slowly. Set “Sink” to 10.', set: { sink: p.sink === 10 ? 15 : 10 } },
      { text: 'Let the notes ring. Set “Fade” to 40.', set: { fade: p.fade === 40 ? 60 : 40 } },
    ],
  };
};

export const explainOctaves: Explain<OctavesParams> = (p, clock) => {
  const pitch = (s: number) => (clock * s) / FINE / 58, long = (32768 / p.fade) * 58;
  const all = [p.stride, ...Array.from({ length: p.jumps }, (_, i) => (p.stride / 2) * 2 ** i)];
  return {
    gist: 'one note leaping up through the octaves',
    steps: [
      start(p.stride, 58, clock, true),
      { title: 'Double it', text: 'Take strides that are twice as long. The speaker moves twice as often, and your ear hears the same note again, only higher. Musicians call that an octave. Go up with the slider.', ...dial('Octaves up', 0, 5, 1, (n) => ({ note: `${rough(pitch(p.stride * 2 ** n))} waves a second`, picture: { close: (clock / pitch(p.stride)) * 2 }, render: walk(p.stride * 2 ** n, 58) })) },
      { title: 'Leap up', text: `Start with one note and drop an octave. Then double the stride again and again, all the way up to ${rough(pitch(all[all.length - 1]))} waves a second. Each note fades away before the next begins. ${BITS}`, picture: { pitch: all.map((s): Note => [pitch(s), long]) }, render: play(renderOctaves, p) },
    ],
    tries: [
      { text: 'Leap faster. Set “Fade” to 60.', set: { fade: p.fade === 60 ? 40 : 60 } },
      { text: 'Start from a new note. Set “Stride” to 600.', set: { stride: p.stride === 600 ? 700 : 600 } },
    ],
  };
};

