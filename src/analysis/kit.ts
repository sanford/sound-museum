import type { DacStream, Engine } from '../engines/types.ts';

// "What's going on?": each way of making sound explains itself in a few steps, from the simplest
// version to the finished one. The words are written from the settings, so they stay true when a slider moves.

/** One pitch and how long it lasts, in ticks. */
export type Note = [hz: number, ticks: number];

/** The picture beside a step: exactly one wave, which loops, the first few waves, the whole sound, or pitch over time. */
export type Picture = { wave: number } | { close: number; loudest?: boolean } | { pitch: Note[] } | 'whole';

export interface Step {
  title: string;
  text: string;
  picture: Picture;
  render(maxCycles: number, clock: number): DacStream;
  /** What to draw faintly behind a close look, to compare with. */
  before?: Step['render'];
  /** A slider that lets you do by hand what the program does by itself. */
  dial?: Dial;
}

export interface Dial { label: string; min: number; max: number; start: number; at(value: number): Setting }
/** One position of a dial: a few words about it, and what it looks and sounds like. */
export type Setting = Pick<Step, 'picture' | 'render'> & { note: string };

/** The parts of a step that has a dial. It opens at `start`. */
export function dial(label: string, min: number, max: number, start: number, at: Dial['at']): Pick<Step, 'picture' | 'render' | 'dial'> {
  const { picture, render } = at(start);
  return { picture, render, dial: { label, min, max, start, at } };
}

/** Something to try, and settings that do it. */
export interface Try { text: string; set: Record<string, number | number[] | undefined> }

export interface Explanation {
  /** What this makes, to finish the sentence "Listen for ...". */
  gist: string;
  /** How it does that, in a sentence or two that make sense on their own, for when it is part of a longer sound. */
  how?: string;
  /** The last step is always the finished sound. */
  steps: Step[];
  tries: Try[];
}

export type Explain<P> = (params: P, clock: number) => Explanation;

/** A step that plays an engine with some settings, for up to `seconds`. */
export function play<P>(render: Engine<P>['render'], params: P, seconds = Infinity) {
  return (max: number, clock: number) => render(params, Math.min(max, seconds * clock), clock);
}

/** Repeat one cycle, given as levels and how many ticks each lasts. */
export function loop(cycle: [level: number, ticks: number][], seconds = 0.8) {
  return (max: number, clock: number): DacStream => {
    const end = Math.min(max, seconds * clock);
    const out: DacStream = { times: [], values: [], length: 0, truncated: false };
    if (cycle.reduce((sum, [, ticks]) => sum + ticks, 0) <= 0) return out;
    while (out.length < end) for (const [level, ticks] of cycle) {
      out.times.push(out.length);
      out.values.push(level);
      out.length += ticks;
    }
    return out;
  };
}

/** A steady square wave. `high` is the part of each cycle spent pushed out. */
export const steady = (ticks: number, high = 0.5) => loop([[255, ticks * high], [0, ticks * (1 - high)]]);

// ---- words

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const count = (n: number) => WORDS[n] ?? n.toLocaleString('en-US');
export const some = (n: number, thing: string, things = `${thing}s`) => `${count(n)} ${n === 1 ? thing : things}`;
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${count(n)} times`);

/** A round number that is easy to read, such as 1,200 or 85. */
export function rough(n: number): string {
  const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(n, 1))) - 1);
  return (n < 10 ? Math.round(n * 10) / 10 : Math.round(n / size) * size).toLocaleString('en-US');
}
export const hz = (n: number) => `${rough(n)} times a second`;

const PARTS: Record<number, string> = { 4: 'a quarter', 5: 'a fifth', 6: 'a sixth', 7: 'a seventh', 8: 'an eighth', 9: 'a ninth', 10: 'a tenth' };
const LENGTHS: [least: number, words: string][] = [[0.95, 'a second'], [0.8, 'almost a second'], [0.7, 'three quarters of a second'], [0.6, 'two thirds of a second'], [0.45, 'half a second'], [0.38, 'four tenths of a second'], [0.29, 'a third of a second']];

/** A length of time in everyday words, close enough to be true. */
export function seconds(s: number): string {
  if (s >= 1.1) return `${s < 9.95 ? Number(s.toFixed(1)) : Math.round(s)} seconds`;
  const words = LENGTHS.find(([least]) => s >= least);
  if (words) return words[1];
  if (s < 0.0095) return 'less than a hundredth of a second';
  const part = Math.round(1 / s);
  return `${PARTS[Math.max(4, part)] ?? `1/${part < 20 ? part : Math.round(part / 5) * 5}`} of a second`;
}

/** A number of sixteenths, as a fraction. */
export function sixteenths(n: number): string {
  let whole = 16;
  while (n % 2 === 0 && whole > 1) { n /= 2; whole /= 2; }
  return n === 1 ? ({ 2: 'half', 4: 'a quarter', 8: 'an eighth', 16: 'a sixteenth' }[whole] ?? 'all') : `${n}/${whole}`;
}

const FRAME = 1 / 60.096;
export const frames = (n: number) => seconds(n * FRAME);

type Shape = 'steady' | 'falls' | 'rises' | 'jumps' | 'turns';
/** How a list of pitches moves, such as "falls from 900 to 80 waves a second". `runs` counts how often it starts over. */
export function movement(pitches: number[]): { verb: string; shape: Shape; runs: number } {
  const first = pitches[0], last = pitches[pitches.length - 1];
  const all = pitches.slice(1).map((v, i) => Math.sign(Math.round((v / pitches[i] - 1) * 1000)));
  const moves = all.filter(Boolean);
  if (pitches.length === 2 && moves.length) return { verb: `jumps from ${rough(first)} to ${rough(last)} waves a second`, shape: 'jumps', runs: 1 };
  const turns = moves.slice(1).filter((m, i) => m !== moves[i]).length;
  if (!moves.length) return { verb: `stays at ${rough(first)} waves a second`, shape: 'steady', runs: 1 };
  if (!turns) return { verb: `${moves[0] < 0 ? 'falls' : 'climbs'} from ${rough(first)} to ${rough(last)} waves a second`, shape: moves[0] < 0 ? 'falls' : 'rises', runs: 1 };
  const range = `between ${rough(Math.min(...pitches))} and ${rough(Math.max(...pitches))} waves a second`;
  // Mostly one way, with single jumps back: the same run, over again
  const way = moves.filter((m) => m < 0).length > moves.length / 2 ? -1 : 1;
  const back = moves.filter((m) => m !== way).length;
  const alone = moves.every((m, i) => m === way || (moves[i - 1] === way && moves[i + 1] !== -way));
  if (alone && back <= moves.length / 3) {
    const runs = moves[moves.length - 1] === way ? back + 1 : back;
    return { verb: runs > 1 ? `${way < 0 ? 'falls' : 'climbs'}, jumps back and ${way < 0 ? 'falls' : 'climbs'} again, ${count(runs)} runs in all, ${range}` : `${way < 0 ? 'falls' : 'climbs'}, then jumps back, ${range}`, shape: way < 0 ? 'falls' : 'rises', runs };
  }
  if (turns > moves.length / 2) return { verb: `jumps up and down ${range}`, shape: 'jumps', runs: 1 };
  return { verb: `${moves[0] < 0 ? 'dips' : 'climbs'} and turns back, ${range}`, shape: 'turns', runs: 1 };
}
export const clampTo = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(v)));

/** Hold one pitch from a list, chosen with a slider, before the program runs through them all. */
export const byHand = (text: string, pitches: number[], wave: (hz: number) => Step['render'], clock: number): Step => ({
  title: 'Move it by hand', text,
  ...dial('Step', 1, Math.max(1, pitches.length), Math.min(2, pitches.length), (n) => ({
    note: `${rough(pitches[n - 1])} waves a second`, picture: { close: (clock / pitches[pitches.length >> 1]) * 4 }, render: wave(pitches[n - 1]),
  })),
});
