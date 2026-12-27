import { Dac, FRAMES_PER_SECOND, POWER_ON_SEED, ShiftRegister } from '../engines/dac.ts';
import { keepInRange } from '../engines/gwave.ts';
import { glide } from '../engines/noise.ts';
import { swing } from '../engines/tones.ts';
import { playWalsh, steps, type PitchStep, type ShapeStep, type WalshProgram } from '../engines/walsh.ts';
import type { DacStream } from '../engines/types.ts';

/**
 * The recipe language: plain JavaScript plus a few words for making sound.
 * There are two main ways to play a wave:
 *   samples(table, ...)  steps through a list of numbers, with the original hardware's timing
 *   tone(shape, ...)     generates a wave from a formula, picking up exactly where the last one ended
 */

/** Takes an angle in radians, returns -1 to 1. */
export type Shape = (x: number) => number;

export interface RecipeSlider { label: string; min: number; max: number; step: number; value: number }
export interface RecipeResult { stream: DacStream; sliders: RecipeSlider[] }

export class RecipeError extends Error {
  line?: number;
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
  ['samples(table, { delay, cycles })', 'Step through a list of numbers from 0 to 255, waiting `delay` between them.'],
  ['samples(table, { speed, cycles })', 'Send samples at a fixed rate and move through the list faster or slower. 256 moves one place per sample.'],
  ['tone(shape, { hz, cycles })', 'Generate a wave from a formula. Each tone carries on exactly where the last one ended.'],
  ['tone(shape, { delay, size, cycles })', 'The same, at the pitch `samples` would give a list of that size.'],
  ['noise({ level, delay, count })', 'Jump randomly between 0 and `level`.'],
  ['crackle({ delay, count })', 'Flip between full on and full off at random moments.'],
  ['glide({ speed, vary, count })', 'Glide from one random level to the next. A speed of 256 moves one level per sample. Use `seconds` in place of `count` to set a length.'],
  ['onOff({ off, on, delay })', 'One cycle: off for a number of counts, then on.'],
  ['swing({ first, second, hold })', 'Flip up and down, waiting `first` then `second`, until `hold` runs out.'],
  ['voices(pitches, { count })', 'Add up to four square waves together, each half as loud as the last.'],
  ['walsh({ delay, pitch, shape, again })', 'Add up Walsh functions to make a wave of 16 levels, while a list of pitch steps and a list of shape steps both run. `again` starts the shape over when it ends.'],
  ['slide(n), slideBy(n), bend(n), stay(cycles), loop(times, steps), jump()', 'Pitch steps for `walsh`. A slide adds n/256 to the delay every cycle of the wave, and a bend adds n once. A jump only takes up time.'],
  ['mix(changes, passes), strength(which, level)', 'Shape steps for `walsh`: keep adding a list of eight changes, or set one function’s strength. Function 0 is the brightest.'],
  ['put(level, ticks)', 'Set the output to a level from 0 to 255, then wait. The sound CPU ticks 895 times a millisecond.'],
  ['wait(ticks)', 'Wait without changing the output.'],
  ['bit()', 'A random 0 or 1.'],
  ['cut(frames, () => { ... })', 'Play something, but cut it off after a number of video frames.'],
  ['hold(ms)', 'Freeze the output where it is.'],
  ['fade(wave, n, original)', 'Subtract n sixteenths of the original, rounded down and wrapped at 256. Works on lists and formulas. On a list it also takes time, as it did on the original CPU.'],
  ['shift(delays, amount, saved)', 'Add an amount to every delay, dropping any that leave the range 1 to 255. It takes time, as it did on the original CPU; `saved` takes some ticks off.'],
  ['wrap(n)', 'Keep a number between 0 and 255 by wrapping around.'],
  ['sine, square, saw, pulse(width)', 'Ready-made shapes. Any formula works too: x => sin(x) * sin(3 * x)'],
  ['table(shape, size)', 'Turn a formula into a list of numbers.'],
  ['repeat(times, i => { ... })', 'Do something a number of times.'],
  ['sweep(from, to, steps)', 'A list of evenly spaced numbers, for use with for...of.'],
  ['slider(label, value, min, max, step)', 'A number you can change with a slider.'],
  ['seed(n)', 'Restart the random numbers from n.'],
];

function number(value: unknown, name: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new RecipeError(`${name} needs to be a number`);
  if (value < min || value > max) throw new RecipeError(`${name} is ${value}, but needs to be from ${min} to ${max}`);
  return value;
}

export function runRecipe(code: string, maxCycles: number, clock: number): RecipeResult {
  const dac = new Dac();
  let random = new ShiftRegister(POWER_ON_SEED);
  const sliders: RecipeSlider[] = [];
  let toneTurns = 0; // where the last tone stopped, 0 to 1
  let place = 0; // where speed-controlled samples have got to, in 1/256ths of an entry
  let placed = false;
  let until = maxCycles;
  /** The word that is part-way through a sound, for words whose first call does a little more. */
  let running = '';
  let swingFirst = 0;
  let phases = [0, 0, 0, 0];
  let lastPitches: number[] = [];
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

  const checkPitch = (list: unknown) => {
    if (!Array.isArray(list)) throw new RecipeError('pitch needs a list of steps, such as [slide(-64), stay(20)]');
    for (const s of list as PitchStep[]) {
      if (s?.do === 'loop') { number(s.times, 'loop', 0, 65536); checkPitch(s.steps); }
      else if (s?.do === 'stay') number(s.cycles, 'stay', 0, 65536);
      else if (s?.do === 'slide') number(s.to, 'slide', -32768, 32767);
      else if (s?.do === 'slideBy' || s?.do === 'bend') number(s.amount, s.do, -32768, 32767);
      else if (s?.do !== 'jump') throw new RecipeError('pitch only takes slide, slideBy, bend, stay, loop and jump');
    }
  };
  const checkShape = (list: unknown) => {
    if (!Array.isArray(list)) throw new RecipeError('shape needs a list of steps, such as [strength(5, 32)]');
    for (const s of list as ShapeStep[]) {
      if (s?.do === 'mix') { checkTable(s.changes, 'mix').forEach((v) => number(v, 'A change', -255, 255)); number(s.passes, 'passes', 1, 65536); }
      else if (s?.do === 'strength') { number(s.of, 'The function', 0, 7); number(s.to, 'strength', -255, 255); }
      else throw new RecipeError('shape only takes mix and strength');
    }
  };

  const words = {
    samples(table: number[], options: { delay?: number; speed?: number; cycles?: number } = {}) {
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
          dac.t += 13 + wait;
          checkTime();
          dac.write(byte(v));
          dac.t += 12;
        }
        dac.t += 6;
      }
    },

    tone(shape: Shape, options: { hz?: number; delay?: number; size?: number; cycles?: number } = {}) {
      starts('tone');
      if (typeof shape !== 'function') throw new RecipeError('tone needs a shape, such as sine');
      const cycles = number(options.cycles ?? 1, 'cycles', 0, 1e6);
      const period = options.hz !== undefined
        ? clock / number(options.hz, 'hz', 1, 20000)
        : number(options.size ?? 72, 'size', 2, 4096) * (25 + 6 * number(options.delay, 'delay', 1, 65535));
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

    noise(options: { level?: number; delay?: number; count?: number } = {}) {
      starts('noise');
      const level = number(options.level ?? 255, 'level', 0, 255);
      const wait = 8 * number(options.delay ?? 1, 'delay', 1, 65535);
      const count = number(options.count ?? 32, 'count', 1, 1e6);
      dac.t += 12;
      for (let i = 0; i < count; i++) {
        const on = random.next();
        dac.t += on ? 40 : 37;
        dac.write(on ? level : 0);
        dac.t += 10 + wait;
        checkTime();
      }
      dac.t += 29;
    },

    crackle(options: { delay?: number; count?: number } = {}) {
      const wait = 6 * number(options.delay ?? 1, 'delay', 1, 65535);
      const count = number(options.count ?? 3, 'count', 1, 1e6);
      if (starts('crackle')) {
        dac.t += 11;
        dac.write(0xff);
        dac.t += 4;
      }
      dac.t += 3;
      for (let i = 0; i < count; i++) {
        dac.t += 30;
        if (random.next()) { dac.t += 6; dac.write(dac.level ^ 0xff); }
        dac.t += 9 + wait;
        checkTime();
      }
      dac.t += 14;
    },

    glide(options: { speed: number; vary?: boolean; slowest?: number; count?: number; seconds?: number }) {
      const speed = Math.floor(number(options.speed, 'speed', 1, 65535));
      const first = starts('glide');
      dac.t += first ? 27 : 50 + (speed < 256 ? 6 : 0);
      if (options.seconds === undefined) {
        const count = number(options.count ?? 1000, 'count', 2, 65536);
        if (glide(dac, random, speed, Boolean(options.vary), count, dac.level, until, options.slowest) === undefined) throw TIME_UP;
        return;
      }
      // The original has no end. Its sample counter still runs, and nudges the noise each time it wraps.
      const end = dac.t - 27 + number(options.seconds, 'seconds', 0, 60) * clock;
      let level: number | undefined = dac.level;
      for (let count = 63772; level !== undefined; count = 65536) {
        level = glide(dac, random, speed, Boolean(options.vary), count, level, Math.min(end, until), options.slowest);
      }
      checkTime();
    },

    onOff(options: { off: number; on: number; delay: number }) {
      const off = number(options.off, 'off', 0, 65536);
      const on = number(options.on, 'on', 1, 65536);
      const count = 15 + 6 * number(options.delay, 'delay', 1, 65535);
      if (starts('onOff')) {
        dac.t += 7;
        dac.write(0);
        dac.t += 4;
      }
      dac.t += 2 + off * count + 13;
      dac.write(0xff);
      dac.t += on * count - 7 + 6;
      dac.write(0);
      dac.t += 10;
      checkTime();
    },

    swing(options: { first: number; second: number; hold: number; level?: number }) {
      const first = number(options.first, 'first', 0, 255);
      const second = number(options.second, 'second', 0, 255);
      const hold = number(options.hold, 'hold', 1, 65535);
      if (starts('swing')) {
        dac.t += 8;
        dac.write(number(options.level ?? 255, 'level', 0, 255));
        dac.t += 14;
      } else if (first !== swingFirst) dac.t += 32; // the original reloads its settings for each sweep
      swingFirst = first;
      if (!swing(dac, first, second, hold, until)) throw TIME_UP;
    },

    put(value: number, ticks = 0) {
      starts('put');
      dac.write(byte(Math.floor(number(value, 'The level', -Infinity, Infinity))));
      dac.t += number(ticks, 'The wait', 0, 1e9);
      checkTime();
    },
    wait(ticks: number) {
      dac.t += number(ticks, 'wait', 0, 1e9);
      checkTime();
    },
    bit: () => random.next(),

    voices(pitches: number[], options: { count?: number } = {}) {
      checkTable(pitches, 'voices');
      const count = number(options.count ?? 256, 'count', 1, 65536);
      if (starts('voices')) phases = [0, 0, 0, 0];
      else {
        dac.t += 5 + 4 * 24 + 6;
        // Voices that were sounding take a little longer to update, and the original checks for pitch 55.
        lastPitches.forEach((p, v) => {
          if (p) dac.t += p === 55 ? 23 : 15;
          if (p === 55 && lastPitches[v + 1] === 0) dac.t += 15; // the voice that joins now
        });
      }
      lastPitches = Array.from({ length: 4 }, (_, v) => number(pitches[v] ?? 0, 'pitch', 0, 255));
      for (let i = 0; i < count; i++) {
        dac.t += 11;
        let sum = 0;
        for (let v = 0; v < 4; v++) {
          phases[v] = (phases[v] + lastPitches[v]) & 0xff;
          dac.t += 41;
          if (phases[v] & 0x80) { sum += 0x80 >> v; dac.t += 3; }
        }
        dac.t += 5;
        dac.write(sum);
        dac.t += 10;
        checkTime();
      }
    },

    ...steps,
    walsh(program: WalshProgram) {
      if (typeof program !== 'object' || !program) throw new RecipeError('walsh needs settings: walsh({ delay, pitch, shape })');
      starts('walsh');
      checkPitch(program.pitch);
      checkShape(program.shape);
      if (!playWalsh(dac, { ...program, delay: number(program.delay, 'delay', 1, 255) }, until)) throw TIME_UP;
    },

    cut(frames: number, body: () => void) {
      number(frames, 'frames', 0, 36000);
      if (typeof body !== 'function') throw new RecipeError('cut needs something to play: cut(4, () => { ... })');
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
      dac.t = Math.max(dac.t, end);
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

    sin: Math.sin, cos: Math.cos, abs: Math.abs, floor: Math.floor, round: Math.round, min: Math.min, max: Math.max, PI: Math.PI,
  };

  let truncated = false;
  try {
    // The braces let a recipe reuse any of these words as its own variable names.
    // eslint-disable-next-line no-new-func -- running the visitor's own recipe is the point; the page does it in a worker
    new Function(...Object.keys(words), `"use strict"; { ${code}\n}`)(...Object.values(words));
  } catch (error) {
    if (error !== TIME_UP) throw withLine(error);
    truncated = true;
  }
  return { stream: dac.finish(truncated), sliders };
}

/** Find which line of the recipe an error came from, where the browser tells us. */
function withLine(error: unknown): RecipeError {
  const message = error instanceof Error ? error.message : String(error);
  const at = error instanceof Error ? /<anonymous>:(\d+):\d+\)?\s*$/m.exec(error.stack ?? '') : null;
  // The generated function puts two lines before the recipe's first.
  return new RecipeError(message, at ? Number(at[1]) - 2 : undefined);
}
