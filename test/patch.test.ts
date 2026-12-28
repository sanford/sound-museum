import assert from 'node:assert/strict';
import { test } from 'node:test';
import { higher, KNOBS, patchFrom, patchLink, PLAIN, RATE, START, surprise, text, tidy, write, type Knob, type Patch } from '../src/lib/patch.ts';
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
    assert.ok(stream.length / CLOCK >= p.seconds * p.times - 0.001 && !stream.truncated);
  }
});

test('the BLIP-64 and the JavaScript make the same wave', () => {
  for (const p of all.slice(0, 45).filter((p) => !p.noise)) {
    const { times, values } = blip(p), samples = js(p);
    let at = 0;
    samples.forEach((v, i) => {
      while (at + 1 < times.length && times[at + 1] <= times[0] + (i * CLOCK) / RATE + 0.01) at++;
      if (Math.abs(values[at] - (v + 1) * 128) > 1e-6) assert.fail(`number ${i} of ${text(write(p))}`);
    });
  }
});

test('no knob can push a sound out of range', () => {
  const loudest: Patch = { ...PLAIN, level1: 1, level2: 1, noise: 1, wave1: Array(32).fill(255), wave2: Array(32).fill(0) };
  for (const p of [loudest, { ...loudest, echo: 0.8, delay: 0.03 }, { ...loudest, crush: 7 }, ...(Object.keys(KNOBS) as Knob[]).flatMap((k) => [0, 1].map((end) => ({ ...PLAIN, noise: 0.3, echo: 0.3, [k]: KNOBS[k][end] })))])
    for (const v of js(p)) if (!(v >= -1 && v < 1)) assert.fail(`${v} in ${text(write(p, 'js'))}`);
});

test('a filter that closes takes the buzz away', () => {
  const rough = (p: Patch) => js(p).reduce((most, v, i, l) => Math.max(most, i ? Math.abs(v - l[i - 1]) : 0), 0);
  assert.ok(rough({ ...PLAIN, bright: 300, dim: 300 }) < rough(PLAIN) / 2);
});

test('a line keeps its name when a knob moves it, and no two share one', () => {
  for (const p of many) for (const language of ['blip', 'js'] as const) { const ids = write(p, language).map((l) => l.id); assert.equal(new Set(ids).size, ids.length); }
  const before = write({ ...PLAIN, to: 200 });
  assert.deepEqual(write({ ...PLAIN, to: 300 }).filter((l, i) => l.text !== before[i].text).map((l) => l.id), ['hz']);
});

test('a link brings back the same sound, and a damaged one brings back nothing', () => {
  for (const p of all) assert.deepEqual(patchFrom(patchLink(p)), p);
  for (const bad of ['', '#s=', '#s=!!!', `#s=${btoa('[{}]')}`, `#s=${btoa('{"wave1":1}')}`, '#p=abc']) assert.equal(patchFrom(bad), undefined);
  const wild = tidy({ ...PLAIN, from: 1e9, seconds: -4, times: '9); alert(1', move: 'x', wave1: Array(32).fill('1); alert(1)') })!;
  assert.deepEqual([wild.from, wild.seconds, wild.times, wild.move, wild.wave1[0]], [4000, 0.03, 1, 'slide', 128]);
});

test('an octave up is twice the pitch', () => assert.equal(higher(PLAIN, 12).from, 880));
