import { CHIP_WAVES } from '../engines/pacman.ts';

/** A sound made on the synth: where its knobs are, and the code that they write. The code is what plays, so what you read is what you hear. */

export const SIZE = 32, RATE = 48000;
export const MOVES = ['slide', 'back', 'jump', 'hop'] as const;
export interface Patch {
  // Generators
  /** Two waves, each as 32 numbers from 0 to 255. */
  wave1: number[]; wave2: number[];
  level1: number; level2: number; noise: number;
  /** How many half steps the second wave is above the first. */
  tune: number;
  // Shapers
  from: number; to: number; move: (typeof MOVES)[number]; seconds: number;
  /** How many sixteenths have been shaved off every number by the end. */
  slivers: number;
  /** Where the filter starts and ends, in waves a second. At the top it is out of the way. */
  bright: number; dim: number;
  /** How much of the sound is spent fading in, and fading out, from 0 to 1. */
  fadeIn: number; fadeOut: number;
  // Effects
  /** How many times the levels have been halved. */
  crush: number;
  times: number; step: number;
  echo: number; delay: number;
}

const fill = (level: (turn: number) => number) => Array.from({ length: SIZE }, (_, i) => Math.round(127.5 + 127.5 * level(i / SIZE)));
const chip = (name: keyof typeof CHIP_WAVES) => CHIP_WAVES[name].map((v) => v * 17);
export const WAVES: [name: string, wave: number[]][] = [
  ['smooth', fill((t) => Math.sin(2 * Math.PI * t))], ['square', fill((t) => (t < 0.5 ? 1 : -1))], ['thin', fill((t) => (t < 0.125 ? 1 : -1))], ['triangle', chip('triangle')],
  ['ramp', fill((t) => 1 - 2 * t)], ['bumpy', chip('bumpy')], ['jagged', chip('jagged')], ['buzz', chip('buzz')], ['bricks', stack(11)],
];
const wave = (name: string) => WAVES.find(([n]) => n === name)![1];


/** Stack up blocky waves that flip 1, 2, 4 and 8 times as often. */
export function stack(bricks: number) {
  const on = [0, 1, 2, 3].filter((b) => bricks & (1 << b));
  return fill((t) => on.reduce((sum, b) => sum + (Math.floor(t * 2 ** (b + 1)) % 2 ? -1 : 1), 0) / (on.length || 1));
}

/** How far each knob turns, and how finely. */
export const KNOBS = {
  level1: [0, 1, 0.01], level2: [0, 1, 0.01], noise: [0, 1, 0.01], tune: [-24, 24, 0.1],
  from: [20, 4000, 1], to: [20, 4000, 1], seconds: [0.03, 1.5, 0.01], slivers: [0, 64, 1], bright: [100, 16000, 1], dim: [100, 16000, 1], fadeIn: [0, 1, 0.01], fadeOut: [0, 1, 0.01],
  crush: [0, 7, 1], times: [1, 8, 1], step: [-12, 12, 1], echo: [0, 0.8, 0.01], delay: [0.03, 0.5, 0.01],
} as const;
export type Knob = keyof typeof KNOBS;
const NAMES = Object.keys(KNOBS) as Knob[];
export const PLAIN: Patch = {
  wave1: wave('square'), wave2: wave('square'), level1: 0.8, level2: 0, noise: 0, tune: 0, from: 440, to: 440, move: 'slide', seconds: 0.4, slivers: 0,
  bright: 16000, dim: 16000, fadeIn: 0, fadeOut: 1, crush: 0, times: 1, step: 0, echo: 0, delay: 0.15,
};
const patch = (changes: Partial<Patch>): Patch => ({ ...PLAIN, ...changes });
export const START: [name: string, patch: Patch][] = [
  ['Laser', patch({ from: 1800, to: 110, seconds: 0.28 })],
  ['Coin', patch({ from: 990, to: 1320, move: 'hop', seconds: 0.5, fadeOut: 0.75 })],
  ['Jump', patch({ wave1: wave('thin'), from: 180, to: 720, seconds: 0.25, fadeOut: 0.3 })],
  ['Boom', patch({ level1: 0, noise: 1, from: 220, to: 20, seconds: 1.4, bright: 9000, dim: 500 })],
  ['Siren', patch({ wave1: wave('triangle'), from: 420, to: 900, move: 'back', seconds: 0.6, times: 3, fadeOut: 0 })],
  ['Power up', patch({ wave1: wave('bricks'), from: 260, to: 520, seconds: 0.09, times: 8, step: 2, fadeOut: 0.2, echo: 0.35, delay: 0.12 })],
  ['Broken wave', patch({ wave1: wave('smooth'), from: 95, to: 95, seconds: 1.5, slivers: 48, fadeOut: 0.1 })],
  ['Hit', patch({ wave1: wave('buzz'), noise: 0.7, from: 700, to: 40, seconds: 0.45, bright: 12000, dim: 900 })],
  ['Two waves', patch({ wave1: wave('ramp'), wave2: wave('ramp'), level2: 0.8, tune: 0.2, from: 110, to: 110, seconds: 1.4, bright: 5000, dim: 300, fadeIn: 0.02, fadeOut: 0.6 })],
  ['Tiny robot', patch({ wave1: wave('jagged'), from: 300, to: 1100, move: 'jump', seconds: 0.35, times: 2, step: 5, crush: 6, fadeOut: 0.3, echo: 0.4, delay: 0.09 })],
];

// ---- limits

/** Make sense of a sound from a link or from storage, which could hold anything. */
export function tidy(from: unknown): Patch | undefined {
  if (!from || typeof from !== 'object') return undefined;
  const p = from as Record<string, unknown>, list = (v: unknown) => (Array.isArray(v) && v.length === SIZE ? v.map((n) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.max(0, Math.min(255, n))) : 128)) : undefined);
  const wave1 = list(p.wave1), wave2 = list(p.wave2);
  if (!wave1 || !wave2) return undefined;
  const out: Patch = { ...PLAIN, wave1, wave2, move: MOVES.find((m) => m === p.move) ?? 'slide' };
  for (const k of NAMES) { const v = p[k]; if (typeof v === 'number' && Number.isFinite(v)) out[k] = snap(k, v); }
  return out;
}
/** The nearest place a knob can really be. */
export function snap(k: Knob, v: number) {
  const [min, max, step] = KNOBS[k];
  return Number(Math.max(min, Math.min(max, Math.round(v / step) * step)).toFixed(2));
}

/** The same sound, some half steps higher or lower. */
export const higher = (p: Patch, halfSteps: number): Patch => ({ ...p, from: Math.round(p.from * 2 ** (halfSteps / 12)), to: Math.round(p.to * 2 ** (halfSteps / 12)) });

/** A sound nobody chose. */
export function surprise(random = Math.random): Patch {
  const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)], maybe = (chance: number, yes: () => number, no: number) => (random() < chance ? yes() : no), hz = () => 60 * 30 ** random();
  const times = pick([1, 1, 1, 2, 4, 7]), from = hz();
  const made: Patch = {
    wave1: pick(WAVES)[1], wave2: pick(WAVES)[1], level1: 0.8, level2: maybe(0.4, () => 0.3 + random() * 0.5, 0), noise: maybe(0.25, () => 0.2 + random() * 0.8, 0), tune: pick([0.1, 7, 12, -12, 5, 19]),
    from, to: maybe(0.2, () => from, hz()), move: pick(['slide', 'slide', 'back', 'jump', 'hop']), seconds: times > 2 ? 0.07 + random() * 0.15 : 0.15 + random() * 0.8,
    slivers: maybe(0.15, () => 10 + random() * 50, 0), bright: maybe(0.4, () => 1500 * 8 ** random(), 16000), dim: maybe(0.4, () => 250 * 10 ** random(), 16000), fadeIn: maybe(0.2, () => random() * 0.5, 0), fadeOut: 0.2 + random() * 0.8,
    crush: maybe(0.2, () => 3 + random() * 4, 0), times, step: pick([-3, 0, 0, 2, 5]), echo: maybe(0.35, () => 0.2 + random() * 0.4, 0), delay: 0.06 + random() * 0.25,
  };
  return tidy(made)!;
}

// ---- the code

/** One line of code. `id` stays the same while its text changes, so that the page can show which line a knob moves. */
export interface Line { id: string; text: string }
type Language = 'blip' | 'js';
const short = (v: number, digits = 3) => String(Number(v.toFixed(digits)));
/** How many levels crushing leaves on each side of the middle. */
export const sides = (crush: number) => 2 ** (7 - crush);
/** How much of the way the filter lets a level move at each step. */
const speed = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / RATE);

/** The sound as a program. As BLIP-64 it runs in the museum, and as JavaScript it runs on any web page, with nothing to install. */
export function write(p: Patch, language: Language = 'blip'): Line[] {
  const js = language === 'js', math = js ? 'Math.' : '', out: Line[] = [];
  let deep = 0;
  const say = (id: string, text = '') => out.push({ id, text: text && '  '.repeat(deep) + text });
  const loop = (id: string, times: number | string, by: string, remark: string) => { say(id, `${js ? `for (let ${by} = 0; ${by} < ${times}; ${by}++) {` : `repeat(${times}, ${by}) {`} // ${remark}`); deep++; };
  const close = (id: string) => { deep--; say(id, '}'); };
  const send = (id: string) => say(id, js ? 'samples.push(Math.floor(level) / 128 - 1)' : `put(level, SECOND / ${RATE}) // move the speaker`);

  const count = Math.round(p.seconds * RATE), bends = p.from !== p.to, climbs = p.times > 1 && p.step !== 0, filters = p.bright < 16000 || p.dim < 16000, echoes = p.echo > 0;
  const loud = [...(p.fadeIn ? [`${math}min(1, along / ${p.fadeIn})`] : []), ...(p.fadeOut ? [`${math}min(1, (1 - along) / ${p.fadeOut})`] : [])];
  // Together they fill the range from 0 to 255, and never go past it
  const whole = Math.max(1, p.level1 + p.level2 + p.noise), part = (level: number) => short(Math.floor((level / whole) * 100) / 100, 2);

  if (js) say('list', 'const samples = []');
  for (const n of [1, 2] as const) {
    if (!p[`level${n}`]) continue;
    const wave = p[`wave${n}`];
    say(`wave${n}`, `const wave${n} = [${wave.slice(0, 16).join(', ')},`);
    say(`more${n}`, `  ${wave.slice(16).join(', ')}] // 32 numbers from 0 to 255`);
  }
  if (echoes) say('heard', 'const heard = []');
  say('gap1');
  if (p.times > 1) loop('times', p.times, 'turn', `play it ${p.times} times`);
  if (climbs) say('step', `const climb = 2 ** (turn * ${p.step} / 12) // each one ${Math.abs(p.step)} half step${Math.abs(p.step) === 1 ? '' : 's'} ${p.step > 0 ? 'higher' : 'lower'}`);
  say('place', 'let place = 0 // how far along the wave we are');
  if (p.noise) say('coin', 'let coin = 0, last = -1');
  if (filters) say('soft', 'let soft = 128');
  loop('seconds', count, 'i', `${p.seconds} seconds, at 48,000 numbers a second`);
  if (bends || loud.length || p.slivers || p.bright !== p.dim) say('along', `const along = i / ${count} // 0 at the start, 1 at the end`);
  if (bends && p.move !== 'slide') say('move', `const way = ${{ back: `1 - ${math}abs(1 - 2 * along) // there and back`, jump: `${math}floor(along * 8) % 2 // jump between the two`, hop: 'along < 0.2 ? 0 : 1 // hop up once', slide: '' }[p.move]}`);
  say('hz', `const hz = ${p.from}${bends ? ` * (${p.to} / ${p.from}) ** ${p.move === 'slide' ? 'along' : 'way'}` : ''}${climbs ? ' * climb' : ''} // waves a second`);
  say('go', `place += 32 * hz / ${RATE}`);
  say('gap2');
  say('mix', 'let level = 128 // the middle: silence');
  if (p.level1) say('level1', `level += (wave1[${math}floor(place) % 32] - 128) * ${part(p.level1)}`);
  if (p.level2) say('level2', `level += (wave2[${math}floor(place${p.tune ? ` * ${short(2 ** (p.tune / 12), 4)}` : ''}) % 32] - 128) * ${part(p.level2)}`);
  if (p.noise) {
    say('flip', `if (${math}floor(place) !== last) coin = ${js ? '(Math.random() < 0.5 ? 0 : 1)' : 'bit()'} * 255 // flip a coin`);
    say('last', `last = ${math}floor(place)`);
    say('noise', `level += (coin - 128) * ${part(p.noise)}`);
  }
  if (p.slivers) { const shaved = `${math}floor(level) - ${math}floor(${p.slivers} * along) * ${math}floor(level / 16)`; say('slivers', `level = ${js ? `(${shaved}) & 255` : `wrap(${shaved})`} // shave slivers off, and roll over below 0`); }
  if (filters) {
    const [a, b] = [short(speed(p.bright)), short(speed(p.dim))];
    say('filter', `soft += (level - soft) * ${a === b ? a : `${a} * (${b} / ${a}) ** along`} // follow slowly, to round off corners`);
    say('softer', 'level = soft');
  }
  if (loud.length) say('loud', `level = 128 + (level - 128) * ${loud.join(' * ')} // fade`);
  if (p.crush) { const gap = short(127 / sides(p.crush), 2); say('crush', `level = 128 + ${math}round((level - 128) / ${gap}) * ${gap} // only ${sides(p.crush) * 2 + 1} levels`); }
  if (echoes) say('hear', 'heard.push(level)'); else send('put');
  close('end1');
  if (p.times > 1) close('end2');

  if (echoes) {
    const late = Math.round(p.delay * RATE), tail = Math.min(Math.round(2.5 * RATE), late * Math.ceil(Math.log(0.03) / Math.log(p.echo)));
    say('gap3');
    say('room', 'const room = []');
    loop('tail', `heard.length + ${tail}`, 'n', 'and a while longer, for the echoes');
    say('back', `const before = n < ${late} ? 128 : room[n - ${late}] // what we heard ${p.delay} seconds ago`);
    say('echo', `const level = 128 + ((n < heard.length ? heard[n] : 128) - 128) * ${short(1 - p.echo, 2)} + (before - 128) * ${p.echo}`);
    say('keep', 'room.push(level)');
    send('put');
    close('end3');
  }
  if (!js) return out;
  const foot = `
// Browsers only allow sound after a click: button.onclick = play
let speaker
function play() {
  speaker ??= new AudioContext()
  const buffer = speaker.createBuffer(1, samples.length, ${RATE})
  buffer.copyToChannel(new Float32Array(samples), 0)
  const sound = speaker.createBufferSource(), volume = speaker.createGain()
  volume.gain.value = 0.4
  sound.buffer = buffer
  sound.connect(volume).connect(speaker.destination)
  sound.start()
}`;
  return [...out, ...foot.split('\n').map((text, i): Line => ({ id: `foot${i}`, text }))];
}
export const text = (lines: Line[]) => lines.map((l) => l.text).join('\n');

// ---- links

const MARK = '#s=';
export const patchLink = (patch: Patch) => MARK + btoa(JSON.stringify(patch)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export function patchFrom(hash: string): Patch | undefined {
  if (!hash.startsWith(MARK) || hash.length > 4000) return undefined;
  try { return tidy(JSON.parse(atob(hash.slice(MARK.length).replaceAll('-', '+').replaceAll('_', '/')))); } catch { return undefined; }
}
