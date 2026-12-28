import { Dac } from './dac.ts';
import type { DacStream, SliderDef } from './types.ts';

// Q*bert's voices. The game has a voice chip, a Votrax SC-01, that knows 64 speech sounds and says one after another.
// The program only sends it numbers, and most of them are random.
//
// This is our own small voice, built the way the chip is: a buzz and a hiss, shaped by filters that slide from one sound
// to the next. The list and the lengths are from the chip's data sheet. The mouth shapes are ours, from what phonetics
// books say about each sound, and none of the chip's own stored numbers are here. So it won't match the chip exactly.

/** One speech sound: how long it lasts, how much buzz and hiss, where the mouth makes the buzz ring, where it makes the hiss ring, and how much of it is silent first. */
export type Speech = [name: string, as: string, ms: number, buzz: number, hiss: number, low: number, middle: number, high: number, hissAt: number, wait: number];
export const SPEECH: Speech[] = [
  ['EH3', 'jacket', 59, 1, 0, 500, 1750, 2500, 1500, 0], ['EH2', 'enlist', 71, 1, 0, 530, 1800, 2500, 1500, 0],
  ['EH1', 'heavy', 121, 1, 0, 530, 1840, 2480, 1500, 0], ['PA0', 'silence', 47, 0, 0, 500, 1500, 2500, 1500, 0],
  ['DT', 'butter', 47, 0.5, 0.3, 350, 1700, 2600, 4000, 0.4], ['A2', 'made', 71, 1, 0, 440, 2050, 2600, 1500, 0],
  ['A1', 'made', 103, 1, 0, 470, 2000, 2550, 1500, 0], ['ZH', 'azure', 90, 0.5, 0.5, 280, 1700, 2400, 2700, 0],
  ['AH2', 'honest', 71, 1, 0, 700, 1150, 2440, 1500, 0], ['I3', 'inhibit', 55, 1, 0, 420, 1850, 2500, 1500, 0],
  ['I2', 'inhibit', 80, 1, 0, 400, 1950, 2550, 1500, 0], ['I1', 'inhibit', 121, 1, 0, 390, 1990, 2550, 1500, 0],
  ['M', 'mat', 103, 0.6, 0, 250, 1100, 2200, 1500, 0], ['N', 'sun', 80, 0.6, 0, 250, 1650, 2600, 1500, 0],
  ['B', 'bag', 71, 0.7, 0, 250, 850, 2200, 1000, 0.6], ['V', 'van', 71, 0.5, 0.2, 250, 1150, 2300, 4500, 0],
  ['CH', 'chip', 71, 0, 0.9, 300, 1800, 2500, 2800, 0], ['SH', 'shop', 121, 0, 0.9, 300, 1800, 2500, 2600, 0],
  ['Z', 'zoo', 71, 0.4, 0.6, 280, 1700, 2600, 5500, 0], ['AW1', 'lawful', 146, 1, 0, 590, 900, 2410, 1500, 0],
  ['NG', 'thing', 121, 0.6, 0, 270, 2200, 2700, 1500, 0], ['AH1', 'father', 146, 1, 0, 730, 1100, 2440, 1500, 0],
  ['OO1', 'looking', 103, 1, 0, 440, 1050, 2240, 1500, 0], ['OO', 'book', 185, 1, 0, 440, 1020, 2240, 1500, 0],
  ['L', 'land', 103, 0.8, 0, 360, 1150, 2700, 1500, 0], ['K', 'trick', 80, 0, 0.8, 300, 1900, 2500, 2000, 0.6],
  ['J', 'judge', 47, 0.5, 0.7, 280, 1800, 2500, 2700, 0.2], ['H', 'hello', 71, 0, 0.5, 500, 1500, 2500, 1500, 0],
  ['G', 'get', 71, 0.7, 0, 250, 2000, 2500, 1800, 0.6], ['F', 'fast', 103, 0, 0.4, 300, 1150, 2300, 4500, 0],
  ['D', 'paid', 55, 0.7, 0, 250, 1700, 2600, 3500, 0.5], ['S', 'pass', 90, 0, 0.9, 300, 1700, 2600, 5800, 0],
  ['A', 'day', 185, 1, 0, 470, 2050, 2600, 1500, 0], ['AY', 'day', 65, 1, 0, 380, 2150, 2700, 1500, 0],
  ['Y1', 'yard', 80, 0.8, 0, 290, 2200, 2900, 1500, 0], ['UH3', 'mission', 47, 1, 0, 520, 1300, 2400, 1500, 0],
  ['AH', 'mop', 250, 1, 0, 730, 1090, 2440, 1500, 0], ['P', 'past', 103, 0, 0.7, 300, 900, 2200, 1000, 0.6],
  ['O', 'cold', 185, 1, 0, 490, 880, 2400, 1500, 0], ['I', 'pin', 185, 1, 0, 390, 1990, 2550, 1500, 0],
  ['U', 'move', 185, 1, 0, 300, 870, 2240, 1500, 0], ['Y', 'any', 103, 1, 0, 290, 2250, 2950, 1500, 0],
  ['T', 'tap', 71, 0, 0.9, 300, 1700, 2600, 4500, 0.6], ['R', 'red', 90, 0.8, 0, 350, 1150, 1600, 1500, 0],
  ['E', 'meet', 185, 1, 0, 270, 2290, 3010, 1500, 0], ['W', 'win', 80, 0.8, 0, 300, 680, 2200, 1500, 0],
  ['AE', 'dad', 185, 1, 0, 660, 1720, 2410, 1500, 0], ['AE1', 'after', 103, 1, 0, 640, 1700, 2410, 1500, 0],
  ['AW2', 'salty', 90, 1, 0, 580, 920, 2410, 1500, 0], ['UH2', 'about', 71, 1, 0, 560, 1250, 2390, 1500, 0],
  ['UH1', 'uncle', 103, 1, 0, 620, 1200, 2390, 1500, 0], ['UH', 'cup', 185, 1, 0, 640, 1190, 2390, 1500, 0],
  ['O2', 'for', 80, 1, 0, 520, 900, 2400, 1500, 0], ['O1', 'aboard', 121, 1, 0, 540, 860, 2400, 1500, 0],
  ['IU', 'you', 59, 1, 0, 300, 1500, 2300, 1500, 0], ['U1', 'you', 90, 1, 0, 300, 1000, 2240, 1500, 0],
  ['THV', 'the', 80, 0.6, 0.15, 280, 1350, 2500, 4800, 0], ['TH', 'thin', 71, 0, 0.35, 300, 1350, 2500, 5000, 0],
  ['ER', 'bird', 146, 1, 0, 490, 1350, 1690, 1500, 0], ['EH', 'get', 185, 1, 0, 530, 1840, 2480, 1500, 0],
  ['E1', 'be', 121, 1, 0, 290, 2250, 2950, 1500, 0], ['AW', 'call', 250, 1, 0, 570, 840, 2410, 1500, 0],
  ['PA1', 'silence', 185, 0, 0, 500, 1500, 2500, 1500, 0], ['STOP', 'silence', 47, 0, 0, 500, 1500, 2500, 1500, 0],
];
export const codeOf = (name: string) => SPEECH.findIndex(([n]) => n === name);

/** The chip takes this many steps a second at its normal speed, a clock of 720 kHz. A faster clock makes all of them shorter. */
export const NORMAL = 20000;
/** Steps a second for a number sent to the board's speed control. Nobody seems to have measured a real board, so this is MAME's guess. */
export const stepsFor = (speed: number) => (950000 + (Math.max(64, speed) - 160) * 5500) / 36;
/** Steps from one buzz to the next, for each of the four pitches the program can ask for. */
export const gapFor = (pitch: number) => 226 - 32 * pitch;

/** Something to say: which speech sound, and which of the four pitches. */
export type Say = [code: number, pitch: number];

/** Say a list of speech sounds. `ticks` gives the length of the next step, or 0 to stop. */
export function speak(list: Iterable<Say>, ticks: () => number, most: number, mouth = true): DacStream {
  const dac = new Dac();
  let buzz = 0, hiss = 0, low = 500, middle = 1500, high = 2500, hissAt = 1500, place = 0, count = 0, coin = 1;
  let rings: [number, number, number][] = [];
  const last = [0, 0, 0, 0, 0, 0, 0, 0];
  const ring = (n: number, x: number) => {
    const [a, b, c] = rings[n], y = a * x + b * last[n * 2] + c * last[n * 2 + 1];
    last[n * 2 + 1] = last[n * 2]; last[n * 2] = y;
    return y;
  };
  const tune = (hz: number, wide: number): [number, number, number] => {
    const c = -Math.exp((-2 * Math.PI * wide) / NORMAL), b = 2 * Math.exp((-Math.PI * wide) / NORMAL) * Math.cos((2 * Math.PI * hz) / NORMAL);
    return [1 - b - c, b, c];
  };
  for (const [code, pitch] of list) {
    const [, , ms, B, H, L, M, T, S, wait] = SPEECH[code], long = ms * 20;
    for (let i = 0; i < long; i++) {
      if (count++ % 16 === 0) {
        const on = i >= long * wait ? 1 : 0;
        buzz += (B * on - buzz) / 8;
        hiss += (H * on - hiss) / 4;
        low += (L - low) / 24; middle += (M - middle) / 24; high += (T - high) / 24; hissAt += (S - hissAt) / 4;
        rings = [tune(low, 80), tune(middle, 110), tune(high, 170), tune(hissAt, 1200)];
      }
      const gap = gapFor(pitch);
      place = place + 1 >= gap ? 0 : place + 1;
      const air = buzz * ((place < 64 ? 1 - place / 64 : 0) - 32 / gap);
      coin = ((coin << 1) | (((coin >> 14) ^ (coin >> 13)) & 1)) & 32767;
      const out = mouth ? ring(2, ring(1, ring(0, air))) * 44 + ring(3, (hiss * (coin & 1 ? 1 : -1) * 1500) / hissAt) * 35 : air * 100;
      dac.write(Math.max(0, Math.min(255, 128 + out)));
      const next = ticks();
      if (!next) return dac.finish(false);
      dac.t += next;
      if (dac.t > most) return dac.finish(true);
    }
  }
  return dac.finish(false);
}

/** The program's own random numbers. It sends each one to the chip whole: six bits pick the sound and two pick the pitch. */
export function* randomSpeech(count: number, seed: number): Generator<Say> {
  let bits = seed * 257;
  yield [codeOf('EH2'), 3];
  for (let i = 1; i < count; i++) {
    bits = ((((bits >> 5) ^ bits) & 1) << 23) | (bits >> 1);
    yield [~bits & 63, (bits >> 6) & 3];
  }
  yield [codeOf('STOP'), 3];
}

// ---- chatter: random speech sounds

export interface ChatterParams { sounds: number; speed: number; seed: number }
const kHz = (speed: number) => `${Math.round((stepsFor(speed) * 36) / 1000).toLocaleString('en-US')} kHz`;
export const CHATTER_SLIDERS: SliderDef<ChatterParams>[] = [
  { key: 'sounds', label: 'Speech sounds', hint: 'How many to say', min: 2, max: 40 },
  { key: 'speed', label: 'Chip speed', hint: 'Faster is higher and shorter. The chip was made to run at 720 kHz', min: 64, max: 255, format: kHz },
  { key: 'seed', label: 'Random seed', hint: 'Every number swears differently', min: 1, max: 65535 },
];
export const renderChatter = (p: ChatterParams, most: number, clock: number) => { const ticks = clock / stepsFor(p.speed); return speak(randomSpeech(p.sounds, p.seed), () => ticks, most); };

// ---- yell: one long vowel, while the chip speeds up and then slows down

export interface YellParams { rise: number; sink: number; start: number; end: number }
export const YELL_SLIDERS: SliderDef<YellParams>[] = [
  { key: 'start', label: 'Starting speed', hint: 'The chip’s speed when the yell begins', min: 64, max: 250, format: kHz },
  { key: 'rise', label: 'Rise', hint: 'How fast the chip speeds up at first', min: 1, max: 60 },
  { key: 'sink', label: 'Sink', hint: 'How fast it slows down after that', min: 1, max: 40 },
  { key: 'end', label: 'Last speed', hint: 'It is over when the speed control gets down to this', min: 10, max: 200 },
];
/** The program changes the speed once each time round its loop, which takes this many ticks. */
export const LOOP = 102;
export function renderYell(p: YellParams, most: number, clock: number): DacStream {
  let speed = p.start, up = true, over = false;
  function* vowel(): Generator<Say> { while (!over) yield [codeOf('O1'), 3]; }
  return speak(vowel(), () => {
    const ticks = clock / stepsFor(speed);
    speed += ((up ? p.rise : -p.sink) / 256) * (ticks / LOOP);
    if (up && speed >= 255) { speed = 255; up = false; }
    if (!up && speed < p.end) over = true;
    return over ? 0 : ticks;
  }, most);
}
