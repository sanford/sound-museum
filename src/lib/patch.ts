import { CHIP_WAVES } from '../engines/pacman.ts';

/** A sound made on the synth: where its knobs are, and the code that they write. The code is what plays, so what you read is what you hear. */

export const SIZE = 32, RATE = 48000;
/** The C in the middle of a piano, in waves a second. An oscillator plays it when its Tune is at 0. */
export const MIDDLE_C = 261.63;
export const TYPES = ['sine', 'triangle', 'pulse', 'noise', 'wavetable'] as const;
export const FILTERS = ['off', 'low', 'high', 'band', 'notch'] as const;
export interface Oscillator {
  on: boolean;
  type: (typeof TYPES)[number];
  /** The wavetable: one wave, as 32 numbers from 0 to 255. */
  wave: number[];
  level: number;
  /** Half steps away from middle C, and hundredths of a half step. */
  tune: number; fine: number;
  /** How many half steps away the note starts, and how many seconds it takes to arrive. */
  bend: number; glide: number;
  /** How much of a pulse is up, how far that moves, and how many times a second. */
  width: number; pwm: number; rate: number;
}
export interface Patch {
  osc: [Oscillator, Oscillator];
  /** The envelope, in seconds, except for `sustain`, which is a level from 0 to 1. `hold` is how long the key is down. */
  attack: number; decay: number; sustain: number; release: number; hold: number;
  filter: (typeof FILTERS)[number];
  /** In waves a second. `env` is how many octaves the envelope moves it. */
  cutoff: number; resonance: number; env: number;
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
export const OSC_KNOBS = {
  level: [0, 1, 0.01], tune: [-36, 36, 1], fine: [-50, 50, 1], bend: [-48, 48, 1], glide: [0.02, 2, 0.01], width: [0.05, 0.95, 0.01], pwm: [0, 1, 0.01], rate: [0.1, 20, 0.1],
} as const;
export const MAIN_KNOBS = {
  attack: [0.005, 2, 0.001], decay: [0.01, 2, 0.001], sustain: [0, 1, 0.01], release: [0.01, 2, 0.001], hold: [0.03, 2, 0.01],
  cutoff: [40, 16000, 1], resonance: [0, 1, 0.01], env: [-6, 6, 0.1],
  crush: [0, 7, 1], times: [1, 8, 1], step: [-12, 12, 1], echo: [0, 0.8, 0.01], delay: [0.03, 0.5, 0.01],
} as const;
export const KNOBS = { ...OSC_KNOBS, ...MAIN_KNOBS };
export type OscKnob = keyof typeof OSC_KNOBS;
export type MainKnob = keyof typeof MAIN_KNOBS;
export type Knob = OscKnob | MainKnob;

export const OSC: Oscillator = { on: true, type: 'pulse', wave: wave('ramp'), level: 0.8, tune: 0, fine: 0, bend: 0, glide: 0.3, width: 0.5, pwm: 0, rate: 2 };
export const PLAIN: Patch = {
  osc: [OSC, { ...OSC, on: false, type: 'triangle' }], attack: 0.005, decay: 0.3, sustain: 0.6, release: 0.2, hold: 0.4,
  filter: 'off', cutoff: 1200, resonance: 0.2, env: 0, crush: 0, times: 1, step: 0, echo: 0, delay: 0.15,
};
const patch = (changes: Partial<Patch>, one: Partial<Oscillator>, two?: Partial<Oscillator>): Patch => ({ ...PLAIN, ...changes, osc: [{ ...PLAIN.osc[0], ...one }, { ...PLAIN.osc[1], on: !!two, ...two }] });
const table = (name: string) => ({ type: 'wavetable', wave: wave(name) }) as const;
export const START: [name: string, patch: Patch][] = [
  ['Laser', patch({ decay: 0.3, sustain: 0, release: 0.3 }, { tune: -14, bend: 48, glide: 0.28 })],
  ['Coin', patch({ sustain: 0.8, release: 0.05, hold: 0.07, times: 2, step: 5, echo: 0.45, delay: 0.12 }, { tune: 23 })],
  ['Jump', patch({ sustain: 1, release: 0.05, hold: 0.22 }, { width: 0.25, tune: 6, bend: -26, glide: 0.25 })],
  ['Boom', patch({ decay: 1.5, sustain: 0, release: 1.2, hold: 1.5, filter: 'low', cutoff: 200, env: 5 }, { type: 'noise', tune: -30, bend: 42, glide: 1.2 })],
  ['Siren', patch({ sustain: 1, release: 0.05, hold: 0.5, times: 3 }, { type: 'triangle', tune: 20, bend: -14, glide: 0.45 })],
  ['Power up', patch({ sustain: 0.7, release: 0.03, hold: 0.07, times: 8, step: 2, echo: 0.35, delay: 0.12 }, table('bricks'))],
  ['Hit', patch({ decay: 0.45, sustain: 0, release: 0.3, filter: 'low', cutoff: 500, env: 5 }, { ...table('buzz'), tune: -14, bend: 40, glide: 0.25 }, { type: 'noise', level: 0.6, tune: -6 })],
  ['Drip', patch({ decay: 0.13, sustain: 0, release: 0.1, hold: 0.13, echo: 0.5, delay: 0.16 }, { type: 'sine', tune: 24, bend: -22, glide: 0.1 })],
  ['Fat bass', patch({ decay: 0.5, sustain: 0.4, release: 0.25, hold: 0.8, filter: 'low', cutoff: 180, resonance: 0.6, env: 4 }, { tune: -24, pwm: 0.7, rate: 1.2 }, { ...table('ramp'), level: 0.7, tune: -24, fine: 9 })],
  ['Soft cloud', patch({ attack: 0.5, decay: 0.6, sustain: 0.7, release: 1, hold: 1.2, filter: 'low', cutoff: 700, resonance: 0.3, env: 2, echo: 0.4, delay: 0.3 }, { ...table('ramp'), fine: -8 }, { ...table('ramp'), level: 0.8, fine: 8 })],
  ['Tiny robot', patch({ sustain: 0.8, release: 0.05, hold: 0.16, filter: 'band', cutoff: 500, resonance: 0.7, env: 2.5, crush: 4, times: 3, step: 4, echo: 0.3, delay: 0.09 }, { ...table('jagged'), tune: 3, bend: 12, glide: 0.12 })],
];

// ---- limits

/** Make sense of a sound from a link or from storage, which could hold anything. */
export function tidy(from: unknown): Patch | undefined {
  if (!from || typeof from !== 'object') return undefined;
  const p = from as Record<string, unknown>;
  if (!Array.isArray(p.osc) || p.osc.length !== 2 || !p.osc.every((o) => o && typeof o === 'object' && Array.isArray(o.wave) && o.wave.length === SIZE)) return undefined;
  const knobs = <T extends object>(out: T, given: Record<string, unknown>, all: object) => { for (const k of Object.keys(all) as Knob[]) { const v = given[k]; if (typeof v === 'number' && Number.isFinite(v)) Object.assign(out, { [k]: snap(k, v) }); } return out; };
  const osc = (p.osc as Record<string, unknown>[]).map((o, i) => knobs({
    ...PLAIN.osc[i], on: typeof o.on === 'boolean' ? o.on : !i, type: TYPES.find((t) => t === o.type) ?? 'pulse',
    wave: (o.wave as unknown[]).map((n) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.max(0, Math.min(255, n))) : 128)),
  }, o, OSC_KNOBS)) as Patch['osc'];
  return knobs({ ...PLAIN, osc, filter: FILTERS.find((f) => f === p.filter) ?? 'off' }, p, MAIN_KNOBS);
}
/** The nearest place a knob can really be. */
export function snap(k: Knob, v: number) {
  const [min, max, step] = KNOBS[k];
  return Number(Math.max(min, Math.min(max, Math.round(v / step) * step)).toFixed(3));
}

/** The same sound, some half steps higher or lower. */
export const higher = (p: Patch, halfSteps: number): Patch => ({ ...p, osc: p.osc.map((o) => ({ ...o, tune: o.tune + halfSteps })) as Patch['osc'] });

/** A sound nobody chose. */
export function surprise(random = Math.random): Patch {
  const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)], maybe = (chance: number, yes: () => number, no = 0) => (random() < chance ? yes() : no), between = (a: number, b: number) => a * (b / a) ** random();
  const times = pick([1, 1, 1, 2, 4, 7]), quick = times > 2, tune = pick([-24, -12, -5, 0, 7, 12, 19]);
  const osc = (on: boolean, level: number, tune: number): Oscillator => ({
    on,    type: pick(['sine', 'triangle', 'pulse', 'pulse', 'noise', 'wavetable', 'wavetable']), wave: pick(WAVES)[1], level, tune, fine: 0,
    bend: maybe(0.6, () => (random() < 0.6 ? 1 : -1) * between(5, 45)), glide: quick ? 0.1 : between(0.06, 0.9), width: 0.1 + random() * 0.4, pwm: maybe(0.4, random), rate: between(0.5, 12),
  });
  const sustain = maybe(0.5, () => 0.3 + random() * 0.7);
  const made = tidy({
    osc: [osc(true, 0.8, tune), { ...osc(random() < 0.5, 0.3 + random() * 0.5, Math.min(36, tune + pick([0, 0, 7, 12, -12]))), fine: pick([-9, 6, 12]) }],
    attack: maybe(0.2, () => between(0.02, 0.3), 0.005), decay: quick ? 0.15 : between(0.15, 1.2), sustain, release: quick ? 0.04 : between(0.05, 0.8), hold: quick ? between(0.05, 0.14) : between(0.15, 0.9),
    filter: pick(['off', 'low', 'low', 'high', 'band', 'notch']), cutoff: between(200, 4000), resonance: random() * 0.85, env: maybe(0.6, () => random() * 7 - 2),
    crush: maybe(0.2, () => 3 + random() * 3), times, step: pick([-3, 0, 2, 5]), echo: maybe(0.35, () => 0.2 + random() * 0.4), delay: between(0.06, 0.35),
  })!;
  // A filter could take out nearly all of it
  return through(made, MIDDLE_C * 2 ** (tune / 12)) < 0.35 ? { ...made, filter: 'off' } : made;
}

/** How loud the envelope is, some seconds in. */
export function loudness(p: Patch, time: number) {
  const loud = time < p.attack ? time / p.attack : Math.max(p.sustain, 1 - ((1 - p.sustain) * (time - p.attack)) / p.decay);
  return time > p.hold ? loud * Math.max(0, 1 - (time - p.hold) / p.release) : loud;
}
/** How many seconds one note lasts, without its echoes. */
export const lasts = (p: Patch) => Math.min(p.hold + p.release, p.sustain ? Infinity : p.attack + p.decay);

/** Whether an oscillator adds anything. */
const sounds = (o: Oscillator) => o.on && o.level > 0;

// ---- the code

/** One line of code. `id` stays the same while its text changes, so that the page can show which line a knob moves. */
export interface Line { id: string; text: string }
type Language = 'blip' | 'js';
const short = (v: number, digits = 3) => String(Number(v.toFixed(digits)));
/** How many levels crushing leaves on each side of the middle. */
export const sides = (crush: number) => 2 ** (7 - crush);

/** The sound as a program. As BLIP-64 it runs in the museum, and as JavaScript it runs on any web page, with nothing to install. */
export function write(p: Patch, language: Language = 'blip'): Line[] {
  const js = language === 'js', math = js ? 'Math.' : '', out: Line[] = [], turn = `2 * ${math}PI`;
  let deep = 0;
  const say = (id: string, text = '') => out.push({ id, text: text && '  '.repeat(deep) + text });
  const loop = (id: string, times: number | string, by: string, remark: string) => { say(id, `${js ? `for (let ${by} = 0; ${by} < ${times}; ${by}++) {` : `repeat(${times}, ${by}) {`} // ${remark}`); deep++; };
  const close = (id: string) => { deep--; say(id, '}'); };
  const send = (id: string) => say(id, js ? `samples.push(${math}floor(128 + 127 * sound) / 128 - 1)` : `put(128 + 127 * sound, SECOND / ${RATE}) // move the speaker`);

  const long = lasts(p), climbs = p.times > 1 && p.step !== 0, echoes = p.echo > 0, on = ([1, 2] as const).filter((n) => sounds(p.osc[n - 1]));
  // Together they fill the range from -1 to 1, and never go past it
  const whole = Math.max(1, on.reduce((sum, n) => sum + p.osc[n - 1].level, 0));

  if (js) say('list', 'const samples = []');
  for (const n of on) {
    const { type, wave } = p.osc[n - 1];
    if (type !== 'wavetable') continue;
    say(`wave${n}`, `const wave${n} = [${wave.slice(0, 16).join(', ')},`);
    say(`more${n}`, `  ${wave.slice(16).join(', ')}] // 32 numbers from 0 to 255`);
  }
  if (echoes) say('heard', 'const heard = []');
  if (out.length) say('gap1');
  if (p.times > 1) loop('times', p.times, 'turn', `play it ${p.times} times`);
  if (climbs) say('step', `const climb = 2 ** (turn * ${p.step} / 12) // each one ${Math.abs(p.step)} half step${Math.abs(p.step) === 1 ? '' : 's'} ${p.step > 0 ? 'higher' : 'lower'}`);
  for (const n of on) {
    say(`place${n}`, `let place${n} = 0 // how many waves so far`);
    if (p.osc[n - 1].type === 'noise') say(`coin${n}`, `let coin${n} = 0, last${n} = -1`);
  }
  if (p.filter !== 'off') say('memory', 'let a = 0, b = 0 // what the filter remembers');
  loop('long', Math.round(long * RATE), 'i', `${short(long)} seconds, at 48,000 numbers a second`);
  say('time', `const time = i / ${RATE} // seconds so far`);
  say('sound', 'let sound = 0 // silence. It goes from -1 to 1');

  for (const n of on) {
    const { type, level, tune, fine, bend, glide, width, pwm, rate } = p.osc[n - 1], part = short(Math.floor((level / whole) * 1000) / 1000);
    say(`gap-osc${n}`);
    say(`hz${n}`, `const hz${n} = ${short(MIDDLE_C * 2 ** ((tune + fine / 100) / 12), 2)}${bend ? ` * 2 ** (${bend} * ${math}max(0, 1 - time / ${glide}) / 12)` : ''}${climbs ? ' * climb' : ''} // waves a second`);
    say(`go${n}`, `place${n} += hz${n} / ${RATE}`);
    if (type === 'sine') say(`mix${n}`, `sound += ${math}sin(${turn} * place${n}) * ${part}`);
    if (type === 'triangle') say(`mix${n}`, `sound += (${math}abs(4 * (place${n} % 1) - 2) - 1) * ${part} // down, and up again`);
    if (type === 'pulse') {
      if (pwm) say(`width${n}`, `const width${n} = ${math}max(0.05, ${math}min(0.95, ${width} + ${short(pwm * 0.45)} * ${math}sin(${turn} * ${rate} * time)))`);
      say(`mix${n}`, `sound += (place${n} % 1 < ${pwm ? `width${n}` : width} ? 1 : -1) * ${part} // up, then down`);
    }
    if (type === 'noise') {
      say(`flip${n}`, `if (${math}floor(32 * place${n}) !== last${n}) coin${n} = ${js ? '(Math.random() < 0.5 ? 0 : 1)' : 'bit()'} * 2 - 1 // flip a coin`);
      say(`last${n}`, `last${n} = ${math}floor(32 * place${n})`);
      say(`mix${n}`, `sound += coin${n} * ${part}`);
    }
    if (type === 'wavetable') say(`mix${n}`, `sound += (wave${n}[${math}floor(32 * place${n}) % 32] / 127.5 - 1) * ${part} // read the wave`);
  }

  say('gap2');
  say('loud', `let loud = time < ${p.attack} ? time / ${p.attack} : ${math}max(${p.sustain}, 1 - ${p.sustain ? `${short(1 - p.sustain, 2)} * ` : ''}(time - ${p.attack}) / ${p.decay}) // attack, decay, sustain`);
  if (long > p.hold) say('release', `if (time > ${p.hold}) loud *= ${math}max(0, 1 - (time - ${p.hold}) / ${p.release}) // let go`);
  if (p.filter !== 'off') {
    say('gap3');
    say('cutoff', `const cutoff = ${p.env ? `${math}max(20, ${math}min(20000, ${p.cutoff} * 2 ** (${p.env} * loud)))` : p.cutoff} // waves a second`);
    say('g', `const g = ${math}sin(${math}PI * cutoff / ${RATE}) / ${math}cos(${math}PI * cutoff / ${RATE})`);
    say('ring', `const ring = ${short(damping(p.resonance))} // the smaller, the more it rings`);
    say('mid', 'const mid = (a + g * (sound - b)) / (1 + g * (g + ring))');
    say('low', 'const low = b + g * mid');
    say('a', 'a = 2 * mid - a');
    say('b', 'b = 2 * low - b');
    say('filter', { low: 'sound = low // keep what is below the cutoff', high: 'sound -= ring * mid + low // keep what is above the cutoff', band: 'sound = ring * mid // keep what is near the cutoff', notch: 'sound -= ring * mid // take out what is near the cutoff' }[p.filter]);
    say('gap4');
  }
  say('amp', `sound = ${p.filter === 'off' ? 'sound' : `${math}max(-1, ${math}min(1, sound))`} * loud`);
  if (p.crush) say('crush', `sound = ${math}round(sound * ${sides(p.crush)}) / ${sides(p.crush)} // only ${sides(p.crush) * 2 + 1} levels`);
  if (echoes) say('hear', 'heard.push(sound)'); else send('put');
  close('end1');
  if (p.times > 1) close('end2');

  if (echoes) {
    const late = Math.round(p.delay * RATE), tail = Math.min(Math.round(2.5 * RATE), late * Math.ceil(Math.log(0.03) / Math.log(p.echo)));
    say('gap5');
    say('room', 'const room = []');
    loop('tail', `heard.length + ${tail}`, 'n', 'and a while longer, for the echoes');
    say('back', `const before = n < ${late} ? 0 : room[n - ${late}] // what we heard ${p.delay} seconds ago`);
    say('echo', `const sound = (n < heard.length ? heard[n] : 0) * ${short(1 - p.echo, 2)} + before * ${p.echo}`);
    say('keep', 'room.push(sound)');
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
  const source = speaker.createBufferSource(), volume = speaker.createGain()
  volume.gain.value = 0.4
  source.buffer = buffer
  source.connect(volume).connect(speaker.destination)
  source.start()
}`;
  return [...out, ...foot.split('\n').map((text, i): Line => ({ id: `foot${i}`, text }))];
}
export const text = (lines: Line[]) => lines.map((l) => l.text).join('\n');

/** The more resonance, the less the filter holds back its own ringing. */
const damping = (resonance: number) => 1.6 * 0.05 ** resonance;
/** How much of a pitch gets through the filter, when the envelope is at 0. */
export function through(p: Patch, hz: number) {
  if (p.filter === 'off') return 1;
  const w = hz / p.cutoff, d = damping(p.resonance) * w, r = 1 - w * w, top = { low: 1, high: w * w, band: d, notch: Math.abs(r) }[p.filter];
  return top / Math.hypot(r, d);
}

// ---- links

const MARK = '#s=';
export const patchLink = (patch: Patch) => MARK + btoa(JSON.stringify(patch)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export function patchFrom(hash: string): Patch | undefined {
  if (!hash.startsWith(MARK) || hash.length > 4000) return undefined;
  try { return tidy(JSON.parse(atob(hash.slice(MARK.length).replaceAll('-', '+').replaceAll('_', '/')))); } catch { return undefined; }
}
