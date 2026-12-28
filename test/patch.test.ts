import assert from 'node:assert/strict';
import { test } from 'node:test';
import { look } from '../src/exhibits/index.ts';
import { fresh, HEARD, higher, patchFrom, patchLink, RATE, stack, START, surprise, text, tidy, write, type Patch } from '../src/lib/patch.ts';
import { runRecipe } from '../src/recipes/runtime.ts';

const CLOCK = 3579545 / 4;
const blip = (p: Patch) => runRecipe(text(write(p)), 61 * CLOCK, CLOCK).stream;
const js = (p: Patch) => new Function(`${text(write(p, 'js'))}\nreturn samples`)() as number[];
let seed = 7;
const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const many = Array.from({ length: 120 }, () => surprise(luck));

test('every sound to start from, and many surprises, run as BLIP-64', () => {
  for (const p of [...START.map(([, p]) => p), ...many]) {
    const stream = blip(p), long = p.reduce((sum, { seconds, times }) => sum + Math.round(seconds * RATE) * times, 0);
    assert.ok(stream.values.length > 2, text(write(p)));
    assert.ok(Math.abs(stream.length / CLOCK - long / RATE) < 0.001, `${stream.length / CLOCK} is not ${long / RATE}`);
  }
});

test('the BLIP-64 and the JavaScript make the same wave', () => {
  for (const p of [...START.map(([, p]) => p), ...many.slice(0, 40)].filter((p) => !p.some((q) => q.noise))) {
    const { times, values } = blip(p), samples = js(p);
    let at = 0;
    samples.forEach((v, i) => {
      while (at + 1 < times.length && times[at + 1] <= times[0] + (i * CLOCK) / RATE + 0.01) at++;
      assert.ok(Math.abs(values[at] - (v + 1) * 128) < 1e-6, `number ${i} of ${text(write(p))}`);
    });
  }
});

test('noise runs as JavaScript too', () => {
  const samples = js(START.find(([name]) => name === 'Boom')![1]);
  assert.equal(samples.length, 1.3 * RATE);
  assert.ok(new Set(samples).size > 50 && samples.every((v) => v >= -1 && v <= 1));
});

test('the same line keeps the same name when a slider moves it, and no two share one', () => {
  for (const p of many) for (const language of ['blip', 'js'] as const) { const ids = write(p, language).map((l) => l.id); assert.equal(new Set(ids).size, ids.length); }
  const [before, after] = [{ ...fresh(), to: 200 }, { ...fresh(), to: 300 }].map((p) => write([p]));
  assert.deepEqual(after.filter((l, i) => l.text !== before[i].text).map((l) => l.id), ['hz1']);
});

test('a link brings back the same sound, and a damaged one brings back nothing', () => {
  for (const p of many) assert.deepEqual(patchFrom(patchLink(p)), p);
  for (const bad of ['', '#s=', '#s=!!!', `#s=${btoa('[{}]')}`, `#s=${btoa('{"wave":1}')}`, '#p=abc']) assert.equal(patchFrom(bad), undefined);
  const wild = tidy([{ ...fresh(), from: 1e9, seconds: -4, times: '9); alert(1', move: 'x', wave: Array(32).fill('1); alert(1)') }])!;
  assert.deepEqual([wild[0].from, wild[0].seconds, wild[0].times, wild[0].move, wild[0].wave[0]], [4000, 0.03, 1, 'slide', 128]);
});

test('one brick is a square wave, and an octave up is twice the pitch', () => {
  assert.deepEqual(stack(1), START[0][1][0].wave);
  assert.equal(higher([fresh()], 12)[0].from, 880);
});

test('every idea points to a sound in the museum', () => {
  for (const [, name, address] of Object.values(HEARD)) { const [id, slug] = address.split('/#'); assert.equal(look(id, name).sound.slug, slug); }
});
