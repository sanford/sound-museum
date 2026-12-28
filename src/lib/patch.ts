import { CHIP_WAVES } from '../engines/pacman.ts';

/** A sound made on the synth page: its settings, and the code that they write. The code is what plays, so what you read is what you hear. */

export const SIZE = 32, RATE = 48000;
export interface Part {
  /** One wave, as 32 numbers from 0 to 255. */
  wave: number[];
  /** Flip a coin for every number, in place of reading the wave. */
  noise: boolean;
  /** Which blocky waves are stacked up to make the wave, one bit for each. 0 if it was made some other way. */
  bricks: number;
  from: number; to: number; move: 'slide' | 'back' | 'jump';
  seconds: number; times: number;
  /** How many half steps higher each new start is. */
  step: number;
  loud: 'out' | 'none' | 'in'; echo: boolean;
  /** How many sixteenths have been shaved off every number by the end. */
  slivers: number;
  /** Each number is squeezed into this many bits. */
  bits: number;
}
export type Patch = Part[];

const fill = (level: (turn: number) => number) => Array.from({ length: SIZE }, (_, i) => Math.round(127.5 + 127.5 * level(i / SIZE)));
const chip = (name: keyof typeof CHIP_WAVES) => CHIP_WAVES[name].map((v) => v * 17);
export const WAVES: [name: string, wave: number[]][] = [
  ['smooth', fill((t) => Math.sin(2 * Math.PI * t))], ['square', fill((t) => (t < 0.5 ? 1 : -1))], ['thin', fill((t) => (t < 0.125 ? 1 : -1))], ['triangle', chip('triangle')],
  ['ramp', fill((t) => 1 - 2 * t)], ['bumpy', chip('bumpy')], ['jagged', chip('jagged')], ['buzz', chip('buzz')],
];
const wave = (name: string) => WAVES.find(([n]) => n === name)![1];

/** Stack up blocky waves that flip 1, 2, 4 and 8 times as often. */
export function stack(bricks: number) {
  const on = [0, 1, 2, 3].filter((b) => bricks & (1 << b));
  return fill((t) => on.reduce((sum, b) => sum + (Math.floor(t * 2 ** (b + 1)) % 2 ? -1 : 1), 0) / (on.length || 1));
}

const PLAIN: Part = { wave: wave('square'), noise: false, bricks: 0, from: 440, to: 440, move: 'slide', seconds: 0.3, times: 1, step: 0, loud: 'out', echo: false, slivers: 0, bits: 8 };
const part = (changes: Partial<Part>): Part => ({ ...PLAIN, ...changes });
export const START: [name: string, patch: Patch][] = [
  ['Laser', [part({ from: 1800, to: 110, seconds: 0.28 })]],
  ['Coin', [part({ from: 990, to: 990, seconds: 0.08, loud: 'none' }), part({ from: 1320, to: 1320, seconds: 0.5 })]],
  ['Jump', [part({ wave: wave('thin'), from: 180, to: 720, seconds: 0.25, loud: 'none' })]],
  ['Boom', [part({ noise: true, from: 220, to: 20, seconds: 1.3 })]],
  ['Siren', [part({ wave: wave('triangle'), from: 420, to: 900, move: 'back', seconds: 0.55, times: 3, loud: 'none' })]],
  ['Power up', [part({ wave: stack(3), bricks: 3, from: 260, to: 520, seconds: 0.09, times: 9, step: 2, loud: 'none' })]],
  ['Broken wave', [part({ wave: wave('smooth'), from: 95, to: 95, seconds: 1.5, loud: 'none', slivers: 48 })]],
  ['Hit', [part({ wave: wave('buzz'), from: 700, to: 90, seconds: 0.14, loud: 'none' }), part({ noise: true, from: 160, to: 25, seconds: 0.6 })]],
];
export const fresh = () => part({});

/** Somewhere each idea is used in the museum. */
export const HEARD: Record<'wave' | 'pitch' | 'again' | 'loud' | 'break', [title: string, name: string, address: string]> = {
  wave: ['Pac-Man', 'Eating dots', 'pacman/#eating-dots'], pitch: ['Q*bert', 'Q*bert falls', 'qbert/#qbert-falls'], again: ['Stargate', 'Warp', 'stargate/#warp'],
  loud: ['Defender', 'Fire', 'defender/#fire'], break: ['Defender', 'Start', 'defender/#start'],
};

// ---- limits

export const LIMITS = { hz: [20, 4000], seconds: [0.03, 1.5], times: [1, 12], step: [-12, 12], slivers: [0, 64], bits: [1, 8] } as const;
const within = (v: unknown, [low, high]: readonly [number, number], plain: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(low, Math.min(high, v)) : plain);
const oneOf = <T extends string>(v: unknown, all: readonly T[], plain: T) => (all.includes(v as T) ? (v as T) : plain);

/** Make sense of a sound from a link or from storage, which could hold anything. */
export function tidy(from: unknown): Patch | undefined {
  if (!Array.isArray(from) || !from.length) return undefined;
  const parts = from.slice(0, 2).map((p: Partial<Record<keyof Part, unknown>> | null): Part | undefined => {
    if (!p || typeof p !== 'object' || !Array.isArray(p.wave) || p.wave.length !== SIZE) return undefined;
    const whole = (v: unknown, limits: readonly [number, number], plain: number) => Math.round(within(v, limits, plain));
    return {
      wave: p.wave.map((v) => whole(v, [0, 255], 128)), noise: p.noise === true, bricks: whole(p.bricks, [0, 15], 0),
      from: whole(p.from, LIMITS.hz, 440), to: whole(p.to, LIMITS.hz, 440), move: oneOf(p.move, ['slide', 'back', 'jump'], 'slide'),
      seconds: Math.round(within(p.seconds, LIMITS.seconds, 0.3) * 100) / 100, times: whole(p.times, LIMITS.times, 1), step: whole(p.step, LIMITS.step, 0),
      loud: oneOf(p.loud, ['out', 'none', 'in'], 'out'), echo: p.echo === true, slivers: whole(p.slivers, LIMITS.slivers, 0), bits: whole(p.bits, LIMITS.bits, 8),
    };
  });
  return parts.every((p) => p) ? (parts as Patch) : undefined;
}

/** The same sound, some half steps higher or lower. */
export const higher = (patch: Patch, halfSteps: number): Patch => patch.map((p) => ({ ...p, from: Math.round(p.from * 2 ** (halfSteps / 12)), to: Math.round(p.to * 2 ** (halfSteps / 12)) }));

/** A sound nobody chose. */
export function surprise(random = Math.random): Patch {
  const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)], hz = () => Math.round(60 * 30 ** random());
  const one = (): Part => {
    const times = pick([1, 1, 2, 4, 7]), bricks = random() < 0.25 ? 1 + Math.floor(random() * 15) : 0, from = hz();
    return part({
      wave: bricks ? stack(bricks) : pick(WAVES)[1], bricks, noise: random() < 0.2, from, to: random() < 0.15 ? from : hz(), move: pick(['slide', 'slide', 'back', 'jump']),
      seconds: Math.round(100 * (times > 2 ? 0.06 + random() * 0.15 : 0.12 + random() * 0.7)) / 100, times, step: times > 1 ? pick([-3, 0, 0, 2, 5]) : 0,
      loud: pick(['out', 'out', 'none', 'in']), echo: times > 1 && random() < 0.4, slivers: random() < 0.2 ? Math.round(10 + random() * 50) : 0, bits: random() < 0.2 ? pick([1, 2, 3]) : 8,
    });
  };
  return random() < 0.3 ? [one(), one()] : [one()];
}

// ---- the code

/** One line of code. `id` stays the same while its text changes, so that the page can show which line a slider moves. */
export interface Line { id: string; text: string }
type Language = 'blip' | 'js';

function writePart(p: Part, n: number, many: boolean, js: boolean): Line[] {
  const out: Line[] = [], say = (id: string, text: string) => out.push({ id: `${id}${n}`, text });
  const math = js ? 'Math.' : '', name = many ? `wave${n}` : 'wave', count = Math.round(p.seconds * RATE);
  const loop = (times: number, by: string) => (js ? `for (let ${by} = 0; ${by} < ${times}; ${by}++) {` : `repeat(${times}, ${by}) {`);
  const climbs = p.step !== 0 && p.times > 1, bends = p.from !== p.to, moves = bends && p.move !== 'slide';

  if (many) say('title', `// Sound ${n}`);
  if (!p.noise) {
    say('about', '// One wave, as 32 numbers from 0 to 255');
    say('wave', `const ${name} = [${p.wave.slice(0, 16).join(', ')},`);
    say('more', `  ${p.wave.slice(16).join(', ')}]`);
  }
  if (p.times > 1) say('times', `${loop(p.times, 'turn')} // start again, ${p.times} times in all`);
  else if (many) say('times', '{');
  if (climbs) say('step', `  const climb = 2 ** (turn * ${p.step} / 12) // each start is ${Math.abs(p.step)} half step${Math.abs(p.step) === 1 ? '' : 's'} ${p.step > 0 ? 'higher' : 'lower'}`);
  say('place', p.noise ? '  let place = 0, last = -1, coin = 0' : '  let place = 0 // how far along the wave we are');
  say('seconds', `  ${loop(count, 'i')} // ${p.seconds} seconds, at 48,000 numbers a second`);
  if (bends || p.loud !== 'none' || p.slivers) say('along', `    const along = i / ${count} // 0 at the start, 1 at the end`);
  if (moves) say('move', p.move === 'back' ? `    const way = 1 - ${math}abs(1 - 2 * along) // there and back` : `    const way = ${math}floor(along * 8) % 2 // jump between the two`);
  say('hz', `    const hz = ${p.from}${bends ? ` * (${p.to} / ${p.from}) ** ${moves ? 'way' : 'along'}` : ''}${climbs ? ' * climb' : ''} // waves a second`);
  say('go', `    place += 32 * hz / ${RATE}`);
  if (p.noise) {
    say('read', `    if (${math}floor(place) !== last) coin = ${js ? '(Math.random() < 0.5 ? 0 : 1)' : 'bit()'} * 255 // flip a coin`);
    say('last', `    last = ${math}floor(place)`);
    say('level', '    let level = coin');
  } else say('read', `    let level = ${name}[${math}floor(place) % 32]`);
  if (p.slivers) {
    const shaved = `level - ${math}floor(${p.slivers} * along) * ${math}floor(level / 16)`;
    say('slivers', `    level = ${js ? `(${shaved}) & 255` : `wrap(${shaved})`} // shave slivers off, and roll over below 0`);
  }
  if (p.bits < 8) say('bits', `    level = ${math}round(level / 255 * ${2 ** p.bits - 1}) * 255 / ${2 ** p.bits - 1} // only ${2 ** p.bits} levels`);
  const quieter = [...(p.loud === 'out' ? ['(1 - along)'] : p.loud === 'in' ? ['along'] : []), ...(p.echo && p.times > 1 ? ['0.6 ** turn'] : [])];
  if (quieter.length) say('loud', `    level = 128 + (level - 128) * ${quieter.join(' * ')} // ${p.loud === 'in' ? 'fade in' : p.loud === 'out' ? 'fade out' : 'each one quieter'}`);
  say('put', js ? '    samples.push(Math.floor(level) / 128 - 1)' : `    put(level, SECOND / ${RATE}) // move the speaker`);
  say('endin', '  }');
  if (p.times > 1 || many) say('end', '}');
  else for (const line of out) if (line.id !== 'more1') line.text = line.text.replace(/^ {2}/, '');
  return out;
}

/** The sound as a program. As BLIP-64 it runs in the museum, and as JavaScript it runs on any web page, with nothing to install. */
export function write(patch: Patch, language: Language = 'blip'): Line[] {
  const js = language === 'js', gap = (id: string): Line => ({ id, text: '' });
  const parts = patch.flatMap((p, i) => [...(i ? [gap('gap')] : []), ...writePart(p, i + 1, patch.length > 1, js)]);
  if (!js) return parts;
  const whole = (id: string, text: string) => text.split('\n').map((t, i): Line => ({ id: `${id}${i}`, text: t }));
  return [...whole('head', 'const samples = []\n'), ...parts, ...whole('foot', `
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
}`)];
}
export const text = (lines: Line[]) => lines.map((l) => l.text).join('\n');

// ---- links

const MARK = '#s=';
export const patchLink = (patch: Patch) => MARK + btoa(JSON.stringify(patch)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export function patchFrom(hash: string): Patch | undefined {
  if (!hash.startsWith(MARK) || hash.length > 4000) return undefined;
  try { return tidy(JSON.parse(atob(hash.slice(MARK.length).replaceAll('-', '+').replaceAll('_', '/')))); } catch { return undefined; }
}
