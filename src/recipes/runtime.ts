import { Dac, FRAMES_PER_SECOND, POWER_ON_SEED, ShiftRegister } from '../engines/dac.ts';
import { keepInRange } from '../engines/gwave.ts';
import type { DacStream } from '../engines/types.ts';
import { friendly } from './friendly.ts';
import { blocks } from './blocks.ts';
import { named } from './names.ts';
import { CHANGES, SIMPLE, SIMPLE_CODE } from './simple.ts';
import { statements, unfinished } from './statements.ts';

/**
 * The recipe language: plain JavaScript plus a few words for making sound.
 * There are two main ways to play a wave:
 *   samples(table, ...)  steps through a list of numbers, with the original hardware's timing
 *   tone(shape, ...)     generates a wave from a formula, picking up exactly where the last one ended
 */

/** Takes an angle in radians, returns -1 to 1. */
export type Shape = (x: number) => number;

export interface RecipeSlider { label: string; min: number; max: number; step: number; value: number }
/** `loud` is set if the program chose how loud to be, so that its volume should not be evened out. */
export interface RecipeResult { stream: DacStream; sliders: RecipeSlider[]; loud?: boolean }

/** A level and how long it lasts, in ticks. A level that is not a number leaves the output where it was. */
type Step = [level: number, ticks: number];

export class RecipeError extends Error {
  line?: number;
  /** The line being played only needs more typing. */
  unfinished?: boolean;
  constructor(message: string, line?: number) {
    super(message);
    this.line = line;
  }
}

/** Thrown to unwind a recipe, or the part of it inside `cut`, once its time is up. */
const TIME_UP = Symbol('time up');

const TURN = 2 * Math.PI;
const byte = (v: number) => ((v % 256) + 256) % 256;

/** One line on each word, shown beside the editor. */
export const WORDS: [example: string, meaning: string][] = [
  ['samples(table, { delay, cycles })', 'Step through a list of numbers from 0 to 255, waiting `delay` between them. Add `halve: true` to halve each number on its way out, as Sinistar does.'],
  ['samples(table, { speed, cycles })', 'Send samples at a fixed rate and move through the list faster or slower. 256 moves one place per sample.'],
  ['tone(shape, { hz, cycles })', 'Generate a wave from a formula. Each tone carries on exactly where the last one ended. Say how long in `seconds` instead of `cycles` if you like.'],
  ['tone(shape, { delay, size, cycles })', 'The same, at the pitch `samples` would give a list of that size.'],
  ['put(level, ticks)', 'Set the output to a level from 0 to 255, then wait. The sound CPU ticks 895 times a millisecond.'],
  ['analog(level, ticks)', 'The same, but the level can have a fraction.'],
  ['wait(ticks)', 'Wait without changing the output.'],
  ['output()', 'The level being sent right now, from 0 to 255.'],
  ['bit()', 'A random 0 or 1. Many of the museum’s programs make their own, to show how the original did it.'],
  ['random()', 'A random number from 0 up to 1. Use `seed` to get a different set.'],
  ['cut(frames) { ... }', 'Play something, but cut it off after a number of video frames.'],
  ['SECOND', 'How many ticks there are in a second.'],
  ['hold(ms)', 'Freeze the output where it is.'],
  ['fade(wave, n, original)', 'Subtract n sixteenths of the original, rounded down and wrapped at 256. Works on lists and formulas. On a list it also takes time, as it did on the original CPU.'],
  ['shift(delays, amount, saved)', 'Add an amount to every delay, dropping any that leave the range 1 to 255. It takes time, as it did on the original CPU; `saved` takes some ticks off.'],
  ['wrap(n)', 'Keep a number between 0 and 255 by wrapping around.'],
  ['sine, square, saw, pulse(width)', 'Ready-made shapes. Any formula of your own works too.'],
  ['table(shape, size)', 'Turn a formula into a list of numbers.'],
  ['repeat(times) { ... }', 'Do something a number of times.'],
  ['repeat(times, i) { ... }', 'The same, and count as you go: `i` is 0, then 1, 2 and so on.'],
  ['sweep(from, to, steps, name) { ... }', 'Go from one number to another in even steps, doing something with each. The number goes by the name you give it.'],
  ['sweep(from, to, steps)', 'The same numbers, as a list.'],
  ['list.each(name) { ... }', 'Do something with each thing in a list, such as `[98, 87, 82].each(hz) { beep(hz) }`. For just one function, `[98, 87, 82].beep()` is enough.'],
  ['list.map(name) { ... }', 'Make a new list, by doing some math with each number in the old one.'],
  ['forever { ... }', 'Do something again and again. `break` gets out.'],
  ['name(x) = ...', 'Teach it some math of your own, such as `shape(x) = sin(x) * sin(3 * x)`.'],
  ['sound([[level, ticks], ...])', 'Make a sound from a list of levels and how long each lasts. It can do everything `beep` can: `.repeat(3)`, `.backwards()` and so on.'],
  ['slider(label, value, min, max, step)', 'A number you can change with a slider.'],
  ['seed(n)', 'Restart the random numbers from n.'],
];

function number(value: unknown, name: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new RecipeError(`${name} needs to be a number`);
  if (value < min || value > max) throw new RecipeError(`${name} is ${value}, but needs to be from ${min} to ${max}`);
  return value;
}

/** Play a recipe. Give a `line`, counting from 0, to hear only the statement on it: what comes before still runs, unheard. */
export function runRecipe(code: string, maxCycles: number, clock: number, bits: ArrayLike<number> = [], line?: number): RecipeResult {
  code = blocks(code);
  let heard = 0;
  if (line !== undefined) {
    const all = statements(code), wanted = all.find((s) => s.from <= line && s.to >= line);
    if (!wanted) return { stream: { times: [], values: [], length: 0, truncated: false }, sliders: [] };
    if (wanted.error && unfinished(wanted.error)) throw Object.assign(new RecipeError('', wanted.from + 1), { unfinished: true });
  }
  const dac = new Dac();
  let random = new ShiftRegister(POWER_ON_SEED);
  const sliders: RecipeSlider[] = [];
  let toneTurns = 0; // where the last tone stopped, 0 to 1
  let place = 0; // where speed-controlled samples have got to, in 1/256ths of an entry
  let placed = false;
  let until = maxCycles;
  /** The word that is part-way through a sound, for words whose first call does a little more. */
  let running = '';
  /** Where the last `cut` ended, so that a row of them keeps perfect time. */
  let cutEnd = 0;
  let cutWrites = -1;
  /** When the current sound was started. Until something takes time, getting it ready is free. */
  let startTime = 0;
  const fresh = () => !dac.times.length || dac.t === startTime;
  /** True once a new sound has made its wave, up to its first sample. */
  let ready = false;

  const starts = (word: string) => { const first = running !== word; running = word; return first; };
  const checkTime = () => { if (dac.t > until) throw TIME_UP; };
  const checkTable = (table: unknown, name: string): number[] => {
    if (!Array.isArray(table) || !table.length) throw new RecipeError(`${name} needs a list of numbers`);
    return table;
  };

  /** Where the tape stood, to be able to go back there. */
  const mark = () => ({ at: dac.times.length, t: dac.t, level: dac.level, toneTurns, running, ready, startTime });
  /** Sounds that are being made into others, and so should not be heard themselves. */
  let used: Sound[] = [];
  let loud = false;

  /**
   * A sound is played as soon as it is made, and remembers its place on the tape. If something else is then made of it,
   * the tape is wound back and the new sound takes its place. That is how both beep() and beep().repeat(3) can work.
   */
  class Sound {
    private readonly times: number[];
    private readonly values: number[];
    private readonly length: number;
    /** Its place on the tape, until it is wound back or played as it is. */
    place?: { from: ReturnType<typeof mark>; at: number; t: number };
    constructor(from: ReturnType<typeof mark>) {
      this.times = dac.times.slice(from.at).map((t) => t - from.t);
      this.values = dac.values.slice(from.at);
      this.length = dac.t - from.t;
      this.place = { from, at: dac.times.length, t: dac.t };
    }
    /** To ask for the steps is to make something of them. */
    get steps(): Step[] {
      if (this.place) { used.push(this); windBack(); }
      const { times, values, length } = this, first = times[0] ?? length;
      return [...(first > 0 ? [[NaN, first] as Step] : []), ...values.map((v, i): Step => [v, (times[i + 1] ?? length) - times[i]])];
    }
    play() {
      // The first time, it may have been heard already
      if (this.place?.at === dac.times.length && this.place.t === dac.t) { this.place = undefined; return this; }
      return sound(this.steps);
    }
  }
  /** Take sounds off the end of the tape, for as long as the last one there is being used. */
  function windBack() {
    for (let last; (last = used.find((s) => s.place!.at === dac.times.length && s.place!.t === dac.t));) {
      const { from } = last.place!;
      dac.times.length = dac.values.length = from.at;
      ({ t: dac.t, level: dac.level, toneTurns, running, ready, startTime } = from);
      last.place = undefined;
      used = used.filter((s) => s !== last);
    }
  }
  function sound(steps: Step[]): Sound {
    if (!Array.isArray(steps) || !steps.every((s) => Array.isArray(s) && s.length === 2)) throw new RecipeError('sound needs a list of pairs: sound([[0, 1000], [255, 1000]])');
    for (const s of used) s.place = undefined;
    used = [];
    const from = mark();
    starts('sound');
    for (const [level, ticks] of steps) {
      if (!Number.isNaN(level)) dac.write(Math.max(0, Math.min(255, number(level, 'The level', -Infinity, Infinity))));
      dac.t += number(ticks, 'The wait', 0, 1e9);
      checkTime();
    }
    return new Sound(from);
  }
  const simple = new Set<unknown>();
  /** Give every list something it can do. Programs run in a worker of their own, so nothing else is touched. */
  const inLists = (name: string, value: (this: unknown[], ...a: never[]) => unknown) => Object.defineProperty(Array.prototype, name, { value, configurable: true, writable: true });
  inLists('each', function (this: unknown[], act: (v: unknown, i: number) => void) {
    if (typeof act !== 'function') throw new RecipeError('each needs something to do: [440, 550].each(hz) { beep(hz) }');
    for (let i = 0; i < this.length; i++) act(this[i], i);
  });

  const words = {
    sound,
    $teach(changes: Record<string, (this: Sound, by?: unknown) => Sound>) {
      for (const [name, change] of Object.entries(changes)) {
        Object.defineProperty(Sound.prototype, name, { value(this: Sound, by?: unknown) {
          if (name === 'then') { if (!(by instanceof Sound)) throw new RecipeError('then needs another sound: beep(660).then(beep(520))'); }
          else if (name === 'repeat') number(by ?? 2, name, 0, 10000);
          else if (name === 'map') { if (typeof by !== 'function') throw new RecipeError('map needs to know how to change a level: beep(440).map(level) { level / 2 }'); }
          else if (/er$/.test(name)) number(by ?? 2, name, 0.001, 1000);
          if (name === 'map') loud = true;
          return change.call(this, by);
        } });
      }
    },
    $word(make: (...a: unknown[]) => void) {
      const word = (...a: unknown[]) => {
        // [440, 550].map(beep) also hands over the place in the list and the list, which are not for the word
        if (a.length === 3 && Array.isArray(a[2])) a.length = 1;
        const from = mark(); make(...a); return new Sound(from); };
      simple.add(word);
      // [440, 550].beep(0.1) does it with each thing in the list
      inLists(make.name, function (this: unknown[], ...rest: unknown[]) { const from = mark(); for (const v of this) word(v, ...rest); return new Sound(from); });
      return word;
    },
    /** A sound that is only given a name is not heard yet. */
    $hush(it: unknown) { if (it instanceof Sound && it.place) { used = [it]; windBack(); used = []; it.place = undefined; } },
    /** A name on a line of its own plays that sound. */
    $again(it: unknown) { if (it instanceof Sound) it.play(); else if (simple.has(it)) (it as () => void)(); },
    samples(table: number[], options: { delay?: number; speed?: number; cycles?: number; halve?: boolean } = {}) {
      checkTable(table, 'samples');
      const cycles = number(options.cycles ?? 1, 'cycles', 1, 65536);
      if (starts('samples')) dac.t += ready ? 16 : dac.times.length ? 9 : 27;
      ready = false;
      if (options.speed !== undefined) {
        const speed = number(options.speed, 'speed', 1, 65535);
        const end = cycles * table.length * 256;
        if (!placed) { place += speed; placed = true; }
        for (; place < end; place += speed) {
          dac.t += 56;
          dac.write(byte(table[Math.floor(place / 256) % table.length]));
          dac.t += 4;
          checkTime();
        }
        place -= end;
        return;
      }
      const wait = 6 * (number(options.delay ?? 1, 'delay', 0, 65535) || 256); // as on the 8-bit CPU, 0 counts as 256
      dac.t += 39;
      for (let c = 0; c < cycles; c++) {
        if (c) dac.t += 43;
        for (const v of table) {
          dac.t += 13 + wait + (options.halve ? 2 : 0);
          checkTime();
          dac.write(options.halve ? byte(v) >> 1 : byte(v));
          dac.t += 12;
        }
        dac.t += 6;
      }
    },

    tone(shape: Shape, options: { hz?: number; delay?: number; size?: number; cycles?: number; seconds?: number } = {}) {
      starts('tone');
      if (typeof shape !== 'function') throw new RecipeError('tone needs a shape, such as sine');
      const period = options.hz !== undefined
        ? clock / number(options.hz, 'hz', 1, 20000)
        : number(options.size ?? 72, 'size', 2, 4096) * (25 + 6 * number(options.delay, 'delay', 1, 65535));
      // A note with no length given is long enough to hear
      const lasts = options.seconds ?? (options.hz !== undefined && options.cycles === undefined ? 0.25 : undefined);
      const cycles = lasts !== undefined ? (number(lasts, 'seconds', 0, 600) * clock) / period : number(options.cycles ?? 1, 'cycles', 0, 1e6);
      const start = dac.t;
      const end = start + cycles * period;
      const step = clock / 192000;
      for (let i = 0; start + i * step < end; i++) {
        dac.t = start + i * step;
        const turns = toneTurns + (i * step) / period;
        const v = shape((turns % 1) * TURN);
        dac.write(127.5 + 127.5 * Math.max(-1, Math.min(1, number(v, 'The shape’s result', -Infinity, Infinity))));
        checkTime();
      }
      dac.t = end;
      toneTurns = (toneTurns + cycles) % 1;
    },

    put(value: number, ticks = 0) {
      starts('put');
      dac.write(byte(Math.floor(number(value, 'The level', -Infinity, Infinity))));
      dac.t += number(ticks, 'The wait', 0, 1e9);
      checkTime();
    },
    analog(level: number, ticks = 0) {
      starts('put');
      dac.write(Math.max(0, Math.min(255, number(level, 'The level', -Infinity, Infinity))));
      dac.t += number(ticks, 'The wait', 0, 1e9);
      checkTime();
    },
    bits,
    wait(ticks: number) {
      dac.t += number(ticks, 'wait', 0, 1e9);
      checkTime();
    },
    output: () => dac.level,
    bit: () => random.next(),

    cut(frames: number, body: () => void) {
      number(frames, 'frames', 0, 36000);
      if (typeof body !== 'function') throw new RecipeError('cut needs something to play: cut(4) { beep() }');
      const outer = until;
      if (!dac.times.length) dac.t = 0; // setting up before the first sound is free
      const start = dac.times.length === cutWrites ? cutEnd : dac.t;
      const end = start + (frames * clock) / FRAMES_PER_SECOND;
      until = Math.min(outer, end);
      running = '';
      startTime = dac.t;
      ready = false;
      try {
        body();
      } catch (error) {
        if (error !== TIME_UP) throw error;
      } finally {
        until = outer;
        running = '';
      }
      dac.t = end; // the next command interrupts at once
      cutEnd = end;
      cutWrites = dac.times.length;
      startTime = dac.t;
      ready = false;
      checkTime();
    },

    shift(delays: number[], amount: number, saved = 0): number[] {
      number(amount, 'shift', -255, 255);
      if (!Array.isArray(delays)) throw new RecipeError('shift needs a list of delays');
      dac.t += 59 - number(saved, 'saved', 0, 59);
      const kept = keepInRange(dac, delays.map((d) => d), amount);
      return kept ? delays.slice(...kept).map((d) => d + amount) : [];
    },
    wrap: byte,

    hold(ms: number) {
      dac.t += (number(ms, 'hold', 0, 60000) / 1000) * clock;
      checkTime();
    },

    fade(wave: number[] | Shape, sixteenths = 1, original: number[] | Shape = wave) {
      number(sixteenths, 'fade', 0, 65536);
      if (typeof wave === 'function') {
        const from = typeof original === 'function' ? original : wave;
        const level = (v: number) => 127.5 + 127.5 * v;
        return (x: number) => byte(level(wave(x)) - sixteenths * Math.floor(level(from(x)) / 16)) / 127.5 - 1;
      }
      checkTable(wave, 'fade');
      const from = checkTable(original, 'fade');
      if (fresh()) ready = true;
      else {
        if (wave === original) dac.t += 22 + 43 * wave.length; // starting again from a fresh copy
        dac.t += 54 + (sixteenths ? 27 + wave.length * (65 + 12 * sixteenths) : 11);
      }
      return wave.map((v, i) => byte(v - sixteenths * Math.floor(from[i % from.length] / 16)));
    },

    sine: Math.sin as Shape,
    square: ((x) => (x < Math.PI ? 1 : -1)) as Shape,
    saw: ((x) => 1 - x / Math.PI) as Shape,
    pulse: (width: number): Shape => (x) => (x < width * TURN ? 1 : -1),
    table: (shape: Shape, size: number) =>
      Array.from({ length: number(size, 'size', 2, 4096) }, (_, i) => Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, shape((i / size) * TURN))))),

    repeat(times: number, body: (i: number) => void) {
      number(times, 'repeat', 0, 1e7);
      if (typeof body !== 'function') throw new RecipeError((body as unknown) instanceof Sound ? 'To repeat a sound, put a dot after it: beep(440).repeat(3)' : 'repeat needs something to do: repeat(3) { beep() }');
      for (let i = 0; i < times; i++) body(i);
    },
    sweep: (from: number, to: number, steps: number) =>
      Array.from({ length: number(steps, 'steps', 1, 1e6) }, (_, i) => (steps === 1 ? from : from + ((to - from) * i) / (steps - 1))),
    slider(label: string, value: number, min: number, max: number, step = 1) {
      const chosen = Math.max(min, Math.min(max, value));
      if (!sliders.some((s) => s.label === label)) sliders.push({ label, min, max, step, value: chosen });
      return chosen;
    },
    seed(n: number) { random = new ShiftRegister(number(n, 'seed', 1, 65535)); },
    random: () => { let v = 0; for (let i = 0; i < 16; i++) v = v * 2 + random.next(); return v / 65536; },

    SECOND: clock,
    listenFromHere() { heard = dac.times.length; },

    sin: Math.sin, cos: Math.cos, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, min: Math.min, max: Math.max, PI: Math.PI,
  };

  let truncated = false;
  try {
    // The braces let a recipe reuse any of these words as its own variable names.
    // eslint-disable-next-line no-new-func -- running the visitor's own recipe is the point; the page does it in a worker
    new Function(...Object.keys(words), `"use strict";${SIMPLE_CODE}\n{ ${named(code, line)}\n}`)(...Object.values(words));
  } catch (error) {
    if (error !== TIME_UP) throw withLine(error, code, [...Object.keys(words), ...[...SIMPLE, ...CHANGES].map((w) => w.name), 'each', 'forever']);
    truncated = true;
  }
  const stream = dac.finish(truncated);
  return { stream: heard ? { ...stream, times: stream.times.slice(heard), values: stream.values.slice(heard) } : stream, sliders, ...(loud ? { loud } : {}) };
}

/** The browser puts two lines before the recipe's first, and the simple words follow. */
const BEFORE = 2 + SIMPLE_CODE.split('\n').length;

/** Say what went wrong, and on which line of the recipe, where that can be told. */
function withLine(error: unknown, code: string, known: string[]): RecipeError {
  if (!(error instanceof Error)) return new RecipeError(String(error));
  const message = friendly(error.message, known);
  // Code that makes no sense never starts, so look for the part to blame
  if (error instanceof SyntaxError) { const bad = statements(code).find((s) => s.error); return new RecipeError(message, bad && bad.from + 1); }
  const lines = [...(error.stack ?? '').matchAll(/<anonymous>:(\d+):\d+\)?\s*$/gm)].map((m) => Number(m[1]) - BEFORE);
  return new RecipeError(message, lines.find((n) => n > 0));
}
