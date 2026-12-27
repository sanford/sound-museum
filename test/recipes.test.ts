import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { FIRE, LANDER_GRAB, START } from '../src/exhibits/stargate-recipes.ts';
import { stargate } from '../src/exhibits/stargate.ts';
import { runRecipe } from '../src/recipes/runtime.ts';

const load = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const golden = { ...load('./stargate-golden.json'), ...load('./stargate-special-golden.json') };
const run = (code: string, settings = {}, seconds = 40) => runRecipe(code, settings, seconds * stargate.clock, stargate.clock);

for (const [name, recipe, command] of [['Start', START[0], 0x0a], ['Fire', FIRE[0], 0x14], ['Lander grab', LANDER_GRAB[0], 0x18]] as const) {
  test(`the ${name} recipe matches the original DAC writes`, () => {
    const { stream: s } = run(recipe.code);
    const g = golden[command];
    const h = createHash('sha256');
    for (let i = 0; i < g.hashed; i++) h.update(`${s.times[i] - s.times[0]},${s.values[i]};`);
    assert.equal(h.digest('hex'), g.sha256);
    assert.equal(s.values.length, g.writes);
  });

  test(`the ${name} recipe matches the built-in engine all the way through`, () => {
    const { stream: s } = run(recipe.code);
    const { engine, params } = stargate.sounds.find((x) => x.name === name)!;
    const e = engine.render(params, 40 * stargate.clock, stargate.clock);
    assert.ok(s.values.every((v, i) => v === e.values[i] && s.times[i] - s.times[0] === e.times[i] - e.times[0]));
  });
}

test('tones join up without a jump, even when the pitch changes', () => {
  const { stream } = run('for (const hz of sweep(900, 200, 30)) tone(sine, { hz, cycles: 0.37 })');
  const biggest = Math.max(...stream.values.map((v, i) => (i ? Math.abs(v - stream.values[i - 1]) : 0)));
  assert.ok(biggest < 127.5 * 2 * Math.PI * (900 / 192000) * 1.1, `jump of ${biggest}`);
});

test('tone and samples line up when given the same delay and size', () => {
  const t = run('tone(sine, { delay: 8, size: 72, cycles: 10 })').stream.length;
  const s = run('repeat(10, () => samples(table(sine, 72), { delay: 8 }))').stream.length;
  assert.ok(Math.abs(t - s) / s < 0.01);
});

test('the modern Start is as long as the original', () => {
  const a = run(START[0].code).stream.length;
  const b = run(START[1].code).stream.length;
  assert.ok(Math.abs(a - b) / a < 0.01);
});

test('sliders are reported and can be changed', () => {
  const { sliders, stream } = run(START[0].code, { Passes: 10 });
  assert.deepEqual(sliders.map((s) => s.label), ['Delay', 'Passes', 'Fade per pass']);
  assert.equal(stream.values.length, 720);
});

test('mistakes give a readable message and a line number', () => {
  assert.throws(() => run('const a = 1\nsamples(5)'), { message: 'samples needs a list of numbers', line: 2 });
  assert.throws(() => run('tone(sine, { hz: 0 })'), /hz is 0, but needs to be from 1 to 20000/);
});

test('endless sounds stop at the time limit', () => {
  assert.ok(run('for (;;) tone(sine, { hz: 440 })', {}, 1).stream.truncated);
});
