import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FILTERS, higher, lasts, MAIN_KNOBS, OSC_KNOBS, patchFrom, patchLink, PLAIN, RATE, START, surprise, text, through, tidy, TYPES, write, type Oscillator, type Patch } from '../src/lib/patch.ts';
import { runRecipe } from '../src/recipes/runtime.ts';

const CLOCK = 3579545 / 4;
const blip = (p: Patch) => runRecipe(text(write(p)), 61 * CLOCK, CLOCK).stream;
const js = (p: Patch) => new Function(`${text(write(p, 'js'))}\nreturn samples`)() as number[];
let seed = 7;
const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const many = Array.from({ length: 80 }, () => surprise(luck)), all = [...START.map(([, p]) => p), ...many];

test('every sound to start from, and many surprises, run as BLIP-64 and make a sound', () => {
  for (const p of all) {
    const stream = blip(p);
    assert.ok(new Set(stream.values).size > 1, text(write(p)));
    assert.ok(stream.length / CLOCK >= lasts(p) * p.times - 0.001 && !stream.truncated);
  }
});

test('the BLIP-64 and the JavaScript make the same wave', () => {
  for (const p of all.slice(0, 45).filter((p) => p.osc.every((o) => o.type !== 'noise' || !o.on))) {
    const { times, values } = blip(p), samples = js(p);
    let at = 0;
    samples.forEach((v, i) => {
      while (at + 1 < times.length && times[at + 1] <= times[0] + (i * CLOCK) / RATE + 0.01) at++;
      if (Math.abs(values[at] - (v + 1) * 128) > 1e-6) assert.fail(`number ${i} of ${text(write(p))}`);
    });
  }
});

const osc = (one: Partial<Oscillator>, p: Partial<Patch> = {}): Patch => ({ ...PLAIN, ...p, osc: [{ ...PLAIN.osc[0], ...one }, PLAIN.osc[1]] });
test('no knob can push a sound out of range', () => {
  const both = (o: Partial<Oscillator>, p: Partial<Patch>): Patch => ({ ...PLAIN, hold: 0.1, ...p, osc: [{ ...PLAIN.osc[0], level: 1, ...o }, { ...PLAIN.osc[1], on: true, level: 1, ...o }] });
  const ends = <T extends object>(all: T) => (Object.entries(all) as [string, readonly number[]][]).flatMap(([k, [min, max]]) => [{ [k]: min }, { [k]: max }]);
  for (const p of [
    ...TYPES.flatMap((type) => [both({ type }, {}), ...FILTERS.map((filter) => both({ type }, { filter, resonance: 1, env: 6, echo: 0.8, delay: 0.03 }))]),
    ...ends(OSC_KNOBS).map((o) => both({ pwm: 1, ...o }, {})), ...ends(MAIN_KNOBS).map((m) => both({}, { filter: 'low', ...m })),
  ]) for (const v of js(p)) if (!(v >= -1 && v < 1)) assert.fail(`${v} in ${text(write(p, 'js'))}`);
});

/** How strongly a pitch is present. */
const strength = (l: number[], hz: number) => { let a = 0, b = 0; l.forEach((v, i) => { a += v * Math.cos((2 * Math.PI * hz * i) / RATE); b += v * Math.sin((2 * Math.PI * hz * i) / RATE); }); return Math.hypot(a, b) / l.length; };
test('each filter lets through what its picture says', () => {
  for (const filter of ['low', 'high', 'band', 'notch'] as const) for (const tune of [-24, 0, 24]) {
    const shape = { sustain: 1, hold: 0.5 }, hz = 261.63 * 2 ** (tune / 12), p = osc({ type: 'sine', tune, level: 0.5 }, { ...shape, filter, cutoff: 500, resonance: 0.2 });
    const got = strength(js(p), hz) / strength(js({ ...p, filter: 'off' }), hz);
    assert.ok(Math.abs(got - through(p, hz)) < 0.03, `${filter} at ${hz}: ${got}, not ${through(p, hz)}`);
  }
});

test('letting go later changes nothing that came before', () => {
  for (const p of START.map(([, p]) => ({ ...p, times: 1, echo: 0 }))) {
    const a = blip({ ...p, hold: 0.1 }).values, b = blip({ ...p, hold: 1 }).values;
    for (let i = 0; i < 1000; i++) assert.equal(a[i], b[i]);
  }
});

test('a line keeps its name when a knob moves it, and no two share one', () => {
  for (const p of many) for (const language of ['blip', 'js'] as const) { const ids = write(p, language).map((l) => l.id); assert.equal(new Set(ids).size, ids.length); }
  const before = write(osc({ width: 0.2 }));
  assert.deepEqual(write(osc({ width: 0.3 })).filter((l, i) => l.text !== before[i].text).map((l) => l.id), ['mix1']);
});

test('a link brings back the same sound, and a damaged one brings back nothing', () => {
  for (const p of all) assert.deepEqual(patchFrom(patchLink(p)), p);
  for (const bad of ['', '#s=', '#s=!!!', `#s=${btoa('[{}]')}`, `#s=${btoa('{"osc":[1,2]}')}`, '#p=abc']) assert.equal(patchFrom(bad), undefined);
  const wild = tidy({ ...osc({ tune: 1e9, type: 'x' as never, wave: Array(32).fill('1); alert(1)') }), hold: -4, times: '9); alert(1', filter: 'x' })!;
  assert.deepEqual([wild.osc[0].tune, wild.osc[0].type, wild.osc[0].wave[0], wild.hold, wild.times, wild.filter], [36, 'pulse', 128, 0.03, 1, 'off']);
});

test('an oscillator that is off is silent, and keeps its knobs', () => {
  const off = (p: Patch, i: number): Patch => ({ ...p, osc: p.osc.map((o, k) => (k === i ? { ...o, on: false } : o)) as Patch['osc'] });
  const fat = START.find(([n]) => n === 'Fat bass')![1], one = off(fat, 1);
  assert.ok(!text(write(one)).includes('place2') && one.osc[1].level === fat.osc[1].level);
  assert.ok(js(off(one, 0)).every((v) => v === 0) && new Set(blip(off(one, 0)).values).size === 1);
});

test('an octave up is twelve half steps, on both oscillators', () => assert.deepEqual(higher(PLAIN, 12).osc.map((o) => o.tune), [12, 12]));
