import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joust } from '../src/exhibits/joust.ts';
import { pacman } from '../src/exhibits/pacman.ts';
import { qbert } from '../src/exhibits/qbert.ts';
import { robotron } from '../src/exhibits/robotron.ts';
import { sinistar } from '../src/exhibits/sinistar.ts';
import { stargate } from '../src/exhibits/stargate.ts';
import { exhibits, look, TRICKS } from '../src/exhibits/index.ts';
import { bitsPerSecond, encode } from '../src/engines/cvsd.ts';
import { LINES } from '../src/lib/recording.ts';
import { SPEECH_RECIPE } from '../src/recipes/speech.ts';
import { evenOut, resample, robotVoice } from '../src/lib/voice.ts';
import { runRecipe } from '../src/recipes/runtime.ts';

const run = (code: string, seconds = 60) => runRecipe(code, seconds * stargate.clock, stargate.clock);
// There are no sound files here, so every spoken line is the robot voice.
for (const { engine } of sinistar.sounds) engine.recording?.use(robotVoice(48000));
const START = stargate.sounds[0].recipes(stargate.sounds[0].params);

// The controls are checked against the original ROM's output, so matching them means matching the ROM.
for (const { id, sounds, clock } of [stargate, robotron, joust, sinistar, qbert, pacman]) for (const { name, engine, params, recipes } of sounds) {
  test(`the ${id} ${name} recipe plays exactly what the controls play`, () => {
    const r = runRecipe(recipes(params)[0].code, 60 * clock, clock, engine.recording?.bits(params, clock)).stream;
    assert.ok(r.values.length);
    const e = engine.render(params, 60 * clock, clock);
    const at = r.values.findIndex((v, i) => v !== e.values[i] || Math.abs(r.times[i] - r.times[0] - (e.times[i] - e.times[0])) > 0.01);
    assert.equal(at, -1, `differs at write ${at}: ${r.values[at]} at ${r.times[at] - r.times[0]}, not ${e.values[at]} at ${e.times[at] - e.times[0]}`);
    assert.equal(r.values.length, e.values.length);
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

test('sliders are reported', () => {
  assert.deepEqual(run(START[0].code).sliders.map((s) => s.label), ['Delay', 'Cycles per step', 'Passes', 'Fade per pass', 'Fade at start']);
});

test('recipes still run when the controls are at their extremes', () => {
  for (const { name, engine, params, recipes } of [...stargate.sounds, ...robotron.sounds, ...joust.sounds, ...sinistar.sounds, ...qbert.sounds, ...pacman.sounds]) {
    for (const s of engine.sliders) for (const v of [s.min, s.max]) {
      for (const recipe of recipes({ ...params, [s.key]: v })) {
        assert.doesNotThrow(() => run(recipe.code, 1), `${name}: ${s.key}=${v}\n${recipe.code}`);
      }
    }
  }
});

test('a random speed never leaves a roar stuck on one level', () => {
  const clock = stargate.clock;
  for (const { game } of exhibits) for (const { name, engine, params, recipes } of game.sounds) {
    if (!('randomSpeed' in params)) continue;
    for (const slows of [0, 1]) {
      const p = { ...params, randomSpeed: 1, slows };
      const e = engine.render(p, 5 * clock, clock), r = run(recipes(p)[0].code, 5).stream;
      let since = 0, longest = 0;
      e.values.forEach((v, i) => { if (i && v !== e.values[i - 1]) { longest = Math.max(longest, e.times[i] - since); since = e.times[i]; } });
      assert.ok(Math.max(longest, e.length - since) < clock / 10, `${game.id} ${name}, slows ${slows}: stuck for ${longest / clock} s`);
      const same = Math.min(e.values.length, r.values.length);
      assert.ok(same > 1000);
      assert.deepEqual(r.values.slice(0, same), e.values.slice(0, same), `${game.id} ${name}: the recipe differs`);
    }
  }
});

test('mistakes give a readable message and a line number', () => {
  assert.throws(() => run('const a = 1\nsamples(5)'), { message: 'samples needs a list of numbers', line: 2 });
  assert.throws(() => run('tone(sine, { hz: 0 })'), /hz is 0, but needs to be from 1 to 20000/);
});

test('endless sounds stop at the time limit', () => {
  assert.ok(run('for (;;) tone(sine, { hz: 440 })', 1).stream.truncated);
});

test('a spoken line comes out of the game page as it does on the speech page', () => {
  const { engine, params } = sinistar.sounds.find((s) => s.name === 'I hunger!')!;
  const rate = bitsPerSecond(stargate.clock);
  const bits = encode(resample(evenOut(robotVoice(48000), 48000), 48000, rate));
  assert.deepEqual(engine.recording!.bits(params, stargate.clock), bits);
  assert.deepEqual(engine.render(params, 60 * stargate.clock, stargate.clock).values, runRecipe(SPEECH_RECIPE, 60 * stargate.clock, stargate.clock, bits).stream.values);
});

test('every spoken line has its recording, links and a star', async () => {
  const { existsSync } = await import('node:fs');
  for (const [name, file] of LINES) {
    const s = sinistar.sounds.find((x) => x.name === name)!;
    assert.ok(existsSync(new URL(`../public/speech/${file}.mp3`, import.meta.url)), file);
    assert.ok(s.recreated && s.links && s.slug === file);
  }
});

test('every sound picture exists', async () => {
  const { existsSync } = await import('node:fs');
  for (const { game } of exhibits) for (const path of [...game.sounds.flatMap((s) => [s.picture, s.icon].filter((x) => x !== undefined)), game.logo.moving, game.logo.still]) {
    assert.ok(existsSync(new URL(`../public/${path}`, import.meta.url)), path);
  }
});

test('every game has its own page, link preview and colors', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const body = (id: string) => read(`${id}/index.html`).split('</head>')[1].replace(`data-game="${id}"`, '');
  for (const { game: { id } } of exhibits) {
    assert.ok(existsSync(new URL(`../public/${id}/card.png`, import.meta.url)), id);
    assert.ok(read(`${id}/index.html`).includes(`data-game="${id}"`), id);
    assert.equal(body(id), body(exhibits[0].game.id), `${id}: apart from the name, every game's page is the same`);
    assert.ok(read('src/style.css').includes(`[data-game=${id}] {`), `${id} has no colors in style.css`);
  }
});

test('the sound list shows every sound once', () => {
  for (const { game } of exhibits) assert.deepEqual(game.groups.flatMap(([, names]) => names).sort(), game.sounds.map((s) => s.name).sort());
});

test('everything on the home page exists', async () => {
  for (const { game, cover } of exhibits) assert.ok(look(game.id, cover).sound?.picture, `${game.id} ${cover}`);
  for (const { from } of TRICKS) for (const [id, name] of from) assert.ok(look(id, name).sound?.icon, `${id} ${name}`);
});

test('the map has every sound but the spoken lines. If this fails, run: npm run map', async () => {
  const { readFileSync } = await import('node:fs');
  const points: { game: string; sound: string }[] = JSON.parse(readFileSync(new URL('../src/map.json', import.meta.url), 'utf8'));
  const wanted = exhibits.flatMap(({ game }) => game.sounds.filter((s) => !s.engine.recording).map((s) => `${game.id} ${s.slug}`));
  assert.deepEqual(points.map((p) => `${p.game} ${p.sound}`).sort(), wanted.sort());
});
