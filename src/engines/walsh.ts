import { Dac } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

/**
 * Tim Murphy's Walsh function sound machine, which makes the Pterodactyl's scream in Joust.
 *
 * It plays a wave of 16 levels. Two small programs run at the same time: one bends the pitch, moving
 * on once per cycle of the wave, and the other reshapes the wave in the spare time between samples.
 * The wave is a sum of Walsh functions, which do for square waves what sine waves do in a Fourier
 * series: add up a few of them to get any shape. Each one only ever adds or subtracts.
 */

/** Which of the 16 samples each Walsh function pushes down, from the brightest to the deepest. */
export const WALSH = [0x5555, 0xaa55, 0x5a5a, 0x9669, 0x6666, 0xcc33, 0x3c3c, 0x0ff0];

/** One instruction for the pitch. Slides are in 1/256ths of a count, added to the delay once a cycle. */
export type PitchStep =
  | { do: 'slide'; to: number } | { do: 'slideBy'; amount: number }
  | { do: 'bend'; amount: number } | { do: 'stay'; cycles: number }
  | { do: 'loop'; times: number; steps: PitchStep[] } | { do: 'jump' };

/**
 * One instruction for the wave: set a single function's strength, keep adding a list of changes, move the
 * whole wave up or down, wait for some cycles, or repeat a few times or forever. A mix can list functions that it leaves alone,
 * which costs a little time.
 */
export type ShapeStep =
  | { do: 'strength'; of: number; to: number } | { do: 'mix'; changes: number[]; passes: number; listed?: number[] }
  | { do: 'lift'; to: number } | { do: 'rest'; cycles: number } | { do: 'repeat'; times: number; steps: ShapeStep[] }
  | { do: 'forever'; steps: ShapeStep[] };

/** The two programs, written as lists. The recipe language has the same words. */
export const steps = {
  slide: (to: number): PitchStep => ({ do: 'slide', to }),
  slideBy: (amount: number): PitchStep => ({ do: 'slideBy', amount }),
  bend: (amount: number): PitchStep => ({ do: 'bend', amount }),
  stay: (cycles: number): PitchStep => ({ do: 'stay', cycles }),
  loop: (times: number, list: PitchStep[]): PitchStep => ({ do: 'loop', times, steps: list }),
  jump: (): PitchStep => ({ do: 'jump' }),
  strength: (of: number, to: number): ShapeStep => ({ do: 'strength', of, to }),
  mix: (changes: number[], passes: number, listed?: number[]): ShapeStep => ({ do: 'mix', changes, passes, listed }),
  lift: (to: number): ShapeStep => ({ do: 'lift', to }),
  rest: (cycles: number): ShapeStep => ({ do: 'rest', cycles }),
  repeat: (times: number, list: ShapeStep[]): ShapeStep => ({ do: 'repeat', times, steps: list }),
  forever: (list: ShapeStep[]): ShapeStep => ({ do: 'forever', steps: list }),
};

export interface WalshProgram {
  delay: number;
  pitch: PitchStep[];
  shape: ShapeStep[];
  /** The eight functions, if they are not Joust's: which samples each one pushes down. */
  functions?: number[];
  /** Start the shape list over when it ends. */
  again?: boolean;
}

/**
 * How much of each sample's delay goes on running the pitch program, for each kind of instruction.
 * It is in counts of 6 ticks. Whatever is left can be spent on the wave.
 */
const BUSY = {
  opening: [3],
  stay: [9, 8],
  startStay: [9, 6, 9],
  bend: [9, 6, 13, 10],
  slide: [9, 6, 13, 12],
  loop: [9, 6, 13, 12, 10],
  jump: [9, 6, 13, 10],
  again: [9, 6, 7, 9, 10],
  leave: [9, 6, 7, 10],
};
type Beat = keyof typeof BUSY;
/** Two instructions are not quite in time: the fourth sample comes a tick early, or four ticks late. */
const SLIP: Partial<Record<Beat, number>> = { slide: -1, loop: 4 };
/** Counts of delay taken up by one step of work on the wave. */
const WORK = 13;
/** The original never plays samples closer together than this. */
const SHORTEST = 25;

const byte = (v: number) => v & 0xff;

/** Run the pitch program, yielding once for each cycle of the wave. */
function* runPitch(voice: { delay: number; slide: number }, list: PitchStep[]): Generator<Beat, void, void> {
  for (const s of list) {
    switch (s.do) {
      case 'slide': voice.slide = s.to; yield 'slide'; break;
      case 'slideBy': voice.slide += s.amount; yield 'slide'; break;
      case 'bend': voice.delay += s.amount * 256; yield 'bend'; break;
      case 'jump': yield 'jump'; break;
      case 'stay':
        yield 'startStay';
        for (let i = 0; i < s.cycles; i++) yield 'stay';
        break;
      case 'loop':
        if (s.times < 1) break;
        yield 'loop';
        for (let i = 1; i <= s.times; i++) { yield* runPitch(voice, s.steps); yield i < s.times ? 'again' : 'leave'; }
    }
  }
}

function* idle(count: number) { for (let i = 0; i < count; i++) yield; }

/** Run the shape program, yielding after each small piece of work. */
function* runShape(wave: number[], list: ShapeStep[], again: boolean, clock: { cycles: number; saved: number }, functions: number[]): Generator<void, void, void> {
  const level: number[] = Array(8).fill(0);
  let last: number[] = Array(8).fill(0);
  function* add(h: number, amount: number) {
    yield* idle(2);
    level[h] += amount;
    for (let i = 0; i < 16; i++) {
      wave[i] = byte(wave[i] + (functions[h] & (0x8000 >> i) ? -amount : amount));
      yield;
      if (i % 8 === 7) yield;
    }
  }
  /** Reading new changes takes a step for each function up to the last one given, and one more for each value. */
  const reading = (given: boolean[]) => (given.includes(true) ? 5 + given.lastIndexOf(true) + given.filter(Boolean).length : 0);
  let height = 0;
  function* run(items: ShapeStep[]): Generator<void, void, void> {
    for (const s of items) {
      if (s.do === 'repeat') {
        yield* idle(5);
        for (let i = 0; i < s.times; i++) { yield* run(s.steps); yield* idle(4); }
        continue;
      }
      if (s.do === 'forever') for (;;) { yield* run(s.steps); yield* idle(3); }
      if (s.do === 'rest') {
        yield;
        for (const until = clock.cycles + s.cycles; clock.cycles < until;) yield;
        continue;
      }
      if (s.do === 'lift') {
        yield* idle(2);
        clock.saved += 4; // this instruction is a little quicker than the others
        yield* idle(2 + 2);
        for (let i = 0; i < 16; i++) { wave[i] = byte(wave[i] + s.to - height); yield; if (i % 8 === 7) yield; }
        height = s.to;
        continue;
      }
      if (s.do === 'strength') {
        yield* idle(4);
        yield* add(s.of, s.to - level[s.of]);
        continue;
      }
      const changes = Array.from({ length: 8 }, (_, h) => s.changes[h] ?? 0);
      const changed = reading(changes.map((v, h) => v !== last[h] || Boolean(s.listed?.includes(h))));
      const afresh = reading(changes.map((v) => v !== 0));
      yield* idle(afresh && changed > 3 + afresh ? 3 + afresh : changed); // clearing the list first can be quicker
      last = changes;
      yield* idle(3);
      for (let n = 0; n < s.passes; n++) {
        yield;
        for (let h = 0; h < 8; h++) { yield; if (changes[h]) yield* add(h, changes[h]); }
        yield;
      }
    }
  }
  do {
    yield* run(list);
    if (again) yield* idle(3);
  } while (again && list.length);
  for (;;) yield;
}

/** Play a program into `dac`. Returns false if it ran into `until`. */
export function playWalsh(dac: Dac, program: WalshProgram, until: number): boolean {
  const voice = { delay: Math.round(program.delay * 256), slide: 0 };
  const wave: number[] = Array(16).fill(0);
  const pitch = runPitch(voice, program.pitch);
  const clock = { cycles: 0, saved: 0 };
  const shape = runShape(wave, program.shape, Boolean(program.again), clock, program.functions ?? WALSH);
  let index = 0;
  let count = 0;
  let dither = 0;
  /** The fraction of the slide lengthens a sample now and then. It was probably meant to be the delay's fraction. */
  let fraction = 0;

  /** Work on the wave for as long as there is time to spare, then send the next level. */
  const sample = (busy: number) => {
    let spare = count - busy;
    for (; spare > 20; spare -= WORK) shape.next();
    dac.t -= clock.saved;
    clock.saved = 0;
    dither += fraction;
    const wait = spare - 9;
    dac.t += 6 * (count - wait + Math.max(1, wait + (dither >> 8))); // the last wait is at least 1, even if time has run out
    dither = byte(dither);
    index = (index + 1) % 16;
    dac.write(wave[index]);
  };
  const cycle = (beat: Beat) => {
    for (let i = 0; i < 16; i++) {
      if (i === 3) { fraction = byte(voice.slide); dac.t += SLIP[beat] ?? 0; } // a new slide has been read by now
      sample(BUSY[beat][i] ?? 2);
      if (i === 0) clock.cycles++;
    }
  };
  /** Set the time between samples for the next cycle. */
  const latch = () => { count = Math.max(SHORTEST, voice.delay >> 8); };

  latch();
  cycle('opening');
  for (;;) {
    voice.delay = (voice.delay + voice.slide) & 0xffff;
    latch();
    const beat = pitch.next();
    if (beat.done) break;
    cycle(beat.value);
    if (dac.t > until) return false;
  }
  sample(9);
  sample(6);
  return true;
}

function render(program: WalshProgram, maxCycles: number): DacStream {
  const dac = new Dac();
  return dac.finish(!playWalsh(dac, program, maxCycles));
}

// ---- screech: a scream that swells, shakes and darkens

export interface ScreechParams {
  delay: number;
  /** Cycles of the wave spent sweeping up at the start. */
  rise: number;
  hold: number;
  /** How fast the pitch falls, in 1/256ths of a count per cycle of the wave. */
  fall: number;
  shakes: number;
  fall2: number;
  shakes2: number;
  depth: number;
  strength: number;
  passes: number;
}

export const SCREECH_SLIDERS: SliderDef<ScreechParams>[] = [
  { key: 'delay', label: 'Starting delay', hint: 'Longer delays sound lower', min: 25, max: 120 },
  { key: 'rise', label: 'Opening sweep', hint: 'Cycles spent sweeping up to the first pitch', min: 0, max: 40 },
  { key: 'hold', label: 'Hold', hint: 'Cycles spent there before the shaking starts', min: 0, max: 126 },
  { key: 'fall', label: 'Fall', hint: 'How fast the pitch falls while it shakes', min: 0, max: 255 },
  { key: 'shakes', label: 'Shakes', hint: 'Times the pitch wobbles on the way down', min: 0, max: 60 },
  { key: 'fall2', label: 'Second fall', hint: 'How fast the pitch falls at the end', min: 0, max: 255 },
  { key: 'shakes2', label: 'Last shakes', hint: 'Wobbles during the second fall', min: 0, max: 60 },
  { key: 'depth', label: 'Shake depth', hint: 'How far each wobble bends the pitch', min: 0, max: 12 },
  { key: 'strength', label: 'Swell step', hint: 'Added to each Walsh function on every pass; big steps wrap around', min: 1, max: 16 },
  { key: 'passes', label: 'Passes', hint: 'How long each Walsh function takes to swell or fade', min: 1, max: 16 },
];

export function renderScreech(p: ScreechParams, maxCycles: number): DacStream {
  const { slide, stay, bend, loop, jump, mix } = steps;
  const shake = [bend(p.depth), bend(-p.depth), bend(-p.depth), bend(p.depth)];
  // Every function swells at once, twice over, then they fade in turn, the brightest first
  const swell = mix(Array(8).fill(p.strength), p.passes);
  const fade = Array.from({ length: 10 }, (_, n) => mix(Array.from({ length: 8 }, (_, h) => (h === n || h === n - 1 ? -p.strength : 0)), p.passes));
  return render({
    delay: p.delay,
    pitch: [
      ...(p.rise ? [slide(-512), stay(p.rise), slide(0), stay(p.hold)] : [jump()]),
      slide(p.fall), loop(p.shakes, shake), slide(p.fall2), loop(p.shakes2, shake),
    ],
    shape: [swell, swell, ...fade],
    again: true,
  }, maxCycles);
}

// ---- skid: a squeal that stutters, then shakes as it rises

export interface SkidParams {
  delay: number;
  /** Times the opening stutter plays. */
  stutters: number;
  /** A gentle slide during the stutter. */
  drift: number;
  rise: number;
  shakes: number;
  depth: number;
  fifth: number;
  sixth: number;
}

export const SKID_SLIDERS: SliderDef<SkidParams>[] = [
  { key: 'delay', label: 'Starting delay', hint: 'Longer delays sound lower', min: 25, max: 120 },
  { key: 'stutters', label: 'Stutters', hint: 'Times the opening squeak plays', min: 1, max: 16 },
  { key: 'drift', label: 'Drift', hint: 'A gentle slide during the stutter', min: 0, max: 64 },
  { key: 'rise', label: 'Rise', hint: 'How fast the pitch climbs at the end', min: 0, max: 128 },
  { key: 'shakes', label: 'Shakes', hint: 'Times the pitch wobbles at the end', min: 1, max: 60 },
  { key: 'depth', label: 'Shake depth', hint: 'How far each wobble bends the pitch', min: 0, max: 12 },
  { key: 'fifth', label: 'Fifth function', hint: 'How much of the fifth Walsh function to add', min: 0, max: 127 },
  { key: 'sixth', label: 'Sixth function', hint: 'How much of the sixth Walsh function to add', min: 0, max: 127 },
];

export function renderSkid(p: SkidParams, maxCycles: number): DacStream {
  const { slide, slideBy, stay, bend, loop, jump, strength } = steps;
  const wobble = [-2, 2, -2, 2, -2].flatMap((amount) => [stay(1), bend(amount)]);
  const stutter = [slideBy(2), ...wobble, stay(1), bend(6), stay(2), slideBy(-256), stay(4), slideBy(256), bend(2)];
  const shake = [bend(p.depth), stay(0), bend(-p.depth), stay(1)];
  return render({
    delay: p.delay,
    pitch: [...(p.drift ? [slide(p.drift)] : []), loop(p.stutters, stutter), ...(p.drift ? [jump()] : []), slide(-p.rise), loop(p.shakes, shake)],
    shape: [strength(5, p.sixth), strength(4, p.fifth)],
  }, maxCycles);
}

// ---- fanfare: a wavering note whose tone keeps churning

/** Sinistar's own set of functions. Some are Walsh functions, and some are uneven. */
export const FANFARE_SHAPES = [0x0000, 0xaaaa, 0x0ff0, 0xc3f0, 0x18cf, 0xc7a1, 0xff00, 0x00ff];

export interface FanfareParams {
  delay: number;
  /** How far the pitch moves with each cycle of the wave. */
  waver: number;
  /** Cycles spent going each way. */
  width: number;
  wavers: number;
  /** How much of the third Walsh function the note starts with. */
  strength: number;
  /** Rounds of changes to the wave. */
  rounds: number;
}

export const FANFARE_SLIDERS: SliderDef<FanfareParams>[] = [
  { key: 'delay', label: 'Delay', hint: 'Longer delays sound lower', min: 25, max: 200 },
  { key: 'waver', label: 'Waver', hint: 'How fast the pitch moves away and back', min: 0, max: 1024 },
  { key: 'width', label: 'Waver width', hint: 'Cycles of the wave spent going each way', min: 1, max: 32 },
  { key: 'wavers', label: 'Wavers', hint: 'How many times it goes away and back', min: 2, max: 100 },
  { key: 'strength', label: 'Third function', hint: 'How much of the third Walsh function to start with', min: 0, max: 127 },
  { key: 'rounds', label: 'Rounds', hint: 'Times the wave is reshaped', min: 0, max: 60 },
];

export function renderFanfare(p: FanfareParams, maxCycles: number): DacStream {
  const { slide, stay, loop, strength, lift, rest, mix, repeat } = steps;
  const waver = [slide(p.waver), stay(p.width - 1), slide(-p.waver), stay(p.width - 1)];
  const churn = [mix([0, 0, 1], 4, [1]), mix([0, -1, 1], 3), mix([0, -1, -1], 1)];
  const first = Math.ceil(p.wavers / 2), some = Math.ceil(p.rounds / 2);
  return render({
    delay: p.delay,
    functions: FANFARE_SHAPES,
    pitch: [loop(first, waver), loop(p.wavers - first, waver)],
    shape: [lift(0), strength(2, 5), rest(5), lift(128), strength(2, p.strength), repeat(some, churn), ...(p.rounds > some ? [repeat(p.rounds - some, churn)] : [])],
  }, maxCycles);
}

// ---- bellow: a rough scream that dives up and back

export interface BellowParams {
  delay: number;
  /** How fast the pitch climbs, then falls, in 1/256ths of a count per cycle of the wave. */
  slide: number;
  /** Cycles spent going each way. */
  width: number;
  /** How far the whole wave heaves up and down on each pass. */
  heave: number;
  passes: number;
  /** How much of the fourth function, which adds a buzz. */
  buzz: number;
}

export const BELLOW_SLIDERS: SliderDef<BellowParams>[] = [
  { key: 'delay', label: 'Starting delay', hint: 'Longer delays sound lower', min: 25, max: 250 },
  { key: 'slide', label: 'Slide', hint: 'How fast the pitch climbs and falls', min: 0, max: 1024 },
  { key: 'width', label: 'Slide length', hint: 'Cycles of the wave spent going each way', min: 1, max: 60 },
  { key: 'heave', label: 'Heave', hint: 'How far the whole wave moves up and down on each pass', min: 0, max: 32 },
  { key: 'passes', label: 'Passes', hint: 'How many times it moves before turning back', min: 1, max: 16 },
  { key: 'buzz', label: 'Buzz', hint: 'How much of the fourth function to add', min: 0, max: 127 },
];

export function renderBellow(p: BellowParams, maxCycles: number): DacStream {
  const { slide, stay, strength, lift, mix, forever } = steps;
  return render({
    delay: p.delay,
    functions: FANFARE_SHAPES,
    pitch: [slide(-p.slide), stay(p.width - 1), slide(p.slide), stay(p.width - 1)],
    shape: [
      lift(128), strength(0, 136), strength(2, 16), strength(1, 8), strength(3, p.buzz), strength(4, 32), strength(4, 5),
      forever([mix([-p.heave], p.passes), mix([p.heave], p.passes)]),
    ],
  }, maxCycles);
}
