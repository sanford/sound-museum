import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exhibits } from '../src/exhibits/index.ts';
import { seconds, sixteenths, movement } from '../src/analysis/kit.ts';
import { more } from '../src/analysis/more.ts';
import { nextRise, peakOf, streamToAudio } from '../src/lib/audio.ts';
import { robotVoice } from '../src/lib/voice.ts';
import type { DacStream } from '../src/engines/types.ts';

const sounds = exhibits.flatMap(({ game }) => game.sounds.map((s) => ({ ...s, id: `${game.id} ${s.name}`, clock: game.clock })));
for (const { engine } of sounds) engine.recording?.use(robotVoice(48000));
const same = (a: DacStream, b: DacStream) => a.values.length === b.values.length && a.length === b.length && a.values.every((v, i) => v === b.values[i] && a.times[i] === b.times[i]);
const words = (e: ReturnType<(typeof sounds)[number]['engine']['explain']>) => [e.gist, e.how ?? '', ...e.steps.flatMap((s) => [s.title, s.text, ...(s.dial ? [s.dial.min, s.dial.start, s.dial.max].map((v) => s.dial!.at(v).note) : [])]), ...e.tries.map((t) => t.text)];
const BROKEN = /undefined|NaN|Infinity|\[object| {2}|\$\{|\.\.| ,|once times|every about| \.(?!\d)/;

test('every sound is explained, and the last step is the sound itself', () => {
  for (const { id, engine, params, clock } of sounds) {
    const { steps, tries } = engine.explain(params, clock);
    assert.ok(steps.length >= 3 && steps.length <= 9, `${id}: ${steps.length} steps`);
    assert.ok(tries.length, `${id} has nothing to try`);
    assert.ok(same(steps[steps.length - 1].render(30 * clock, clock), engine.render(params, 30 * clock, clock)), id);
  }
});

test('every step can be heard', () => {
  for (const { id, engine, params, clock } of sounds) for (const step of engine.explain(params, clock).steps) {
    const stream = step.render(30 * clock, clock);
    assert.ok(stream.length / clock > 0.01, `${id}: ${step.title} lasts ${stream.length / clock} s`);
    assert.ok(new Set(stream.values).size > 1, `${id}: ${step.title} is silent`);
    assert.ok(streamToAudio({ ...stream, length: Math.min(stream.length, clock) }, clock, 8000).some((v) => Math.abs(v) > 0.5), `${id}: ${step.title}`);
  }
});

test('the words have no gaps in them', () => {
  for (const { id, engine, params, clock } of sounds) for (const text of words(engine.explain(params, clock))) assert.doesNotMatch(text, BROKEN, id);
});

test('everything to try uses real sliders, stays in range and changes the sound', () => {
  for (const { id, engine, params, clock } of sounds) for (const { text, set } of engine.explain(params, clock).tries) {
    for (const [, label] of text.matchAll(/“([A-Z][^”]*)”/g)) assert.ok(engine.sliders.some((s) => s.label === label), `${id}: there is no “${label}”`);
    for (const [key, value] of Object.entries(set)) {
      if (typeof value !== 'number') continue;
      const slider = engine.sliders.find((s) => s.key === key);
      assert.ok(slider && value >= slider.min && value <= slider.max, `${id}: ${key} = ${value}`);
    }
    const changed = { ...params, ...Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined)) } as typeof params;
    assert.ok(!same(engine.render(changed, 30 * clock, clock), engine.render(params, 30 * clock, clock)), `${id}: “${text}” changes nothing`);
  }
});

test('explanations survive any slider setting, and still end with the real sound', () => {
  const seen = new Set<unknown>();
  for (const { id, engine, params, clock } of sounds) {
    if (seen.has(engine)) continue;
    seen.add(engine);
    for (const s of engine.sliders) for (const v of [s.min, s.max]) {
      const p = { ...params, [s.key]: v };
      const e = engine.explain(p, clock);
      for (const text of words(e)) assert.doesNotMatch(text, BROKEN, `${id}: ${s.key} = ${v}`);
      assert.ok(same(e.steps[e.steps.length - 1].render(2 * clock, clock), engine.render(p, 2 * clock, clock)), `${id}: ${s.key} = ${v}`);
    }
  }
});

test('the pitches drawn are the pitches played', () => {
  let checked = 0;
  for (const { id, engine, params, clock } of sounds) {
    const { steps } = engine.explain(params, clock);
    const last = steps[steps.length - 1];
    if (typeof last.picture === 'string' || !('pitch' in last.picture)) continue;
    const real = engine.render(params, 30 * clock, clock);
    const drawn = last.picture.pitch.reduce((sum, [, ticks]) => sum + ticks, 0);
    assert.ok(Math.abs(drawn / real.length - 1) < 0.05, `${id}: ${(drawn / clock).toFixed(3)} s drawn, ${(real.length / clock).toFixed(3)} s played`);
    checked++;
  }
  assert.ok(checked > 25, `only ${checked} checked`);
});

test('a held wavetable note has the pitch the words give', () => {
  let checked = 0;
  for (const { id, engine, params, clock } of sounds) {
    const [first] = engine.explain(params, clock).steps;
    const said = /Play it over and over, ([\d,.]+) times a second/.exec(first.text);
    if (!said) continue;
    // Find how far apart the repeats are by matching the wave with itself
    const { times, values } = first.render(clock, clock);
    const size = values.findIndex((_, n) => n > 1 && values.length > n * 3 && values.slice(0, n * 2).every((v, i) => v === values[i + n]));
    const hz = clock / (times[size] - times[0]);
    assert.ok(Math.abs(Number(said[1].replace(',', '')) / hz - 1) < 0.08, `${id}: says ${said[1]}, plays ${hz.toFixed(0)}`);
    checked++;
  }
  assert.ok(checked > 60, `only ${checked} checked`);
});

test('lengths of time are true', () => {
  const parts: Record<string, number> = { 'a second': 1, 'almost a second': 0.87, 'three quarters': 0.75, 'two thirds': 2 / 3, 'half a second': 0.5, 'four tenths': 0.4, 'a third': 1 / 3, 'a quarter': 0.25, 'a fifth': 0.2, 'a sixth': 1 / 6, 'a seventh': 1 / 7, 'an eighth': 1 / 8, 'a ninth': 1 / 9, 'a tenth': 0.1 };
  for (let s = 0.01; s < 40; s *= 1.03) {
    const text = seconds(s);
    const value = /^[\d.]+ seconds$/.test(text) ? parseFloat(text) : text.startsWith('1/') ? 1 / parseFloat(text.slice(2)) : parts[text.replace(/ of a second$/, '')];
    assert.ok(Math.abs(value / s - 1) < 0.18, `${s.toFixed(3)} s is not ${text}`);
  }
  assert.deepEqual([1, 2, 4, 8, 3, 6, 15].map(sixteenths), ['a sixteenth', 'an eighth', 'a quarter', 'half', '3/16', '3/8', '15/16']);
});

test('the shape of a tune is described correctly', () => {
  assert.equal(movement([900, 500, 100]).shape, 'falls');
  assert.equal(movement([100, 500, 100, 500, 100]).shape, 'jumps');
  assert.equal(movement([900, 500, 100, 300, 800]).shape, 'turns');
  assert.deepEqual([movement([9, 5, 1, 9, 5, 1, 9, 5, 1].map((v) => v * 100))].map(({ shape, runs }) => [shape, runs]), [['falls', 3]]);
  assert.equal(movement([400, 400]).shape, 'steady');
});

test('every slider in an explanation can be heard and seen from end to end', () => {
  let dials = 0;
  for (const { id, engine, params, clock } of sounds) {
    const { steps } = engine.explain(params, clock);
    assert.ok(!steps[steps.length - 1].dial, `${id} ends on a slider`);
    for (const { title, dial, render } of steps) {
      if (!dial) continue;
      dials++;
      assert.ok(dial.min < dial.max && dial.start >= dial.min && dial.start <= dial.max, `${id}: ${title} ${dial.min} ${dial.start} ${dial.max}`);
      assert.ok(same(dial.at(dial.start).render(clock, clock), render(clock, clock)), `${id}: ${title}`);
      const [a, b] = [dial.min, Math.ceil((dial.min + dial.max) / 2)].map((v) => dial.at(v).render(clock, clock));
      assert.ok(a.length && b.length && !same(a, b), `${id}: ${title} does nothing`);
    }
  }
  assert.ok(dials > 100, `only ${dials}`);
});

test('shaving Start by hand gives the very waves the sound plays', () => {
  const start = sounds.find((s) => s.id === 'defender Start')!;
  const steps = start.engine.explain(start.params, start.clock).steps;
  assert.deepEqual(steps.map((s) => s.title), ['Start with one tiny wave', 'Shave off one sliver', 'Keep shaving', 'Why did it break?', 'Let it fall apart']);
  const { values } = start.engine.render(start.params, 30 * start.clock, start.clock);
  const { dial } = steps[2];
  assert.equal(dial!.max, 256);
  assert.ok(same(dial!.at(0).render(start.clock, start.clock), dial!.at(256).render(start.clock, start.clock)), 'the wave comes back whole');
  // The program shaves the wave once before it plays it at all
  for (const n of [1, 2, 16, 17, 18, 100, 256]) assert.deepEqual(dial!.at(n).render(start.clock, start.clock).values.slice(0, 72), values.slice((n - 1) * 72, n * 72), `after ${n}`);
});

test('moving a slider joins one steady wave to the next without a click', () => {
  const RATE = 48000;
  const step = (a: Float32Array | number[]) => { let most = 0; for (let i = 1; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - a[i - 1])); return most; };
  const start = sounds.find((s) => s.id === 'defender Start')!;
  const { dial } = start.engine.explain(start.params, start.clock).steps[2];
  const heard = (n: number) => streamToAudio(dial!.at(n).render(start.clock, start.clock), start.clock, RATE, 255);
  for (let n = 0; n < 12; n++) {
    const a = heard(n), b = heard(n + 1);
    const cut = Math.floor(nextRise(a, 9000 + n * 37)), join = Math.floor(nextRise(b, 4800));
    const joined = [...a.slice(cut - 2000, cut), ...b.slice(join, join + 2000)];
    assert.ok(step(joined) <= Math.max(step(a.slice(4800, 30000)), step(b.slice(4800, 30000))) * 1.5, `${n}: a jump of ${step(joined)}`);
  }
  assert.equal(nextRise(new Float32Array(100), 0), -1);
});

test('shaving slivers off really is quieter', () => {
  const start = sounds.find((s) => s.id === 'defender Start')!;
  const { steps } = start.engine.explain(start.params, start.clock);
  const { dial, before } = steps[2];
  const full = peakOf(before!(start.clock, start.clock), start.clock, 48000);
  const loud = [0, 4, 8, 12, 15].map((n) => {
    const a = streamToAudio(dial!.at(n).render(start.clock, start.clock), start.clock, 48000, full).slice(10000, 20000);
    return Math.sqrt(a.reduce((sum, v) => sum + v * v, 0) / a.length);
  });
  for (let i = 1; i < loud.length; i++) assert.ok(loud[i] < loud[i - 1] * 0.85, loud.join(' '));
});

test('waveshaping is named wherever a wave is broken, and only once', () => {
  let named = 0;
  for (const { id, engine, params, clock } of sounds) {
    const texts = engine.explain(params, clock).steps.map((s) => s.text);
    const times = texts.filter((t) => t.includes('waveshaping')).length;
    assert.ok(times <= 1, id);
    if (texts.some((t) => t.includes('clock hand'))) assert.equal(times, 1, id);
    named += times;
  }
  assert.ok(named > 5, `${named}`);
});

test('a step that loops one wave shows a wave that really repeats', () => {
  let looped = 0;
  for (const { id, engine, params, clock } of sounds) for (const { title, picture, render } of engine.explain(params, clock).steps) {
    if (typeof picture === 'string' || !('wave' in picture)) continue;
    looped++;
    const { times, values, length } = render(clock, clock);
    const later = Math.round((0.1 * clock) / picture.wave) * picture.wave;
    assert.ok(length > later + picture.wave * 2, `${id}, ${title}: long enough to loop`);
    const at = (t: number) => values[times.findLastIndex((x) => x <= t)];
    for (let k = 0; k < 60; k++) {
      const t = times[0] + (picture.wave * (k + 0.37)) / 60;
      assert.equal(at(t), at(t + later), `${id}, ${title}`);
      assert.equal(at(t + later), at(t + later + picture.wave), `${id}, ${title}`);
    }
  }
  assert.ok(looped > 50, `${looped}`);
});

test('a sound starts from its own middle, without a new click, and ends in silence', () => {
  const RATE = 48000, clock = 48000 * 8;
  // A square wave of 480 Hz that ends high
  const square: DacStream = { times: [], values: [], length: 40 * 800, truncated: false };
  for (let i = 0; i < 80; i++) { square.times.push(i * 400); square.values.push(i % 2 ? 255 : 0); }
  const audio = streamToAudio(square, clock, RATE), first = audio.subarray(0, 100);
  assert.ok(Math.abs(Math.max(...first) + Math.min(...first)) < 0.12, 'its first wave is centered');
  assert.equal(audio.at(-1), 0);
  for (const { id, engine, params, clock } of sounds.filter((s) => !s.engine.recording)) {
    const stream = engine.render(params, clock, clock);
    if (!stream.times.length) continue;
    const a = streamToAudio(stream, clock, RATE);
    let most = 0;
    for (let i = 1; i < Math.min(a.length, RATE * 0.05); i++) most = Math.max(most, Math.abs(a[i] - a[i - 1]));
    assert.ok(Math.abs(a[0]) <= most * 1.02 + 0.001, `${id} starts with a click`);
  }
});

test('links to the primer land on a stop, and never repeat within a sound', () => {
  const stops = new Set([...readFileSync('primer/index.html', 'utf8').matchAll(/<section class="lesson" id="(\w+)"/g)].map((m) => m[1])), used = new Set<string>();
  let linked = 0;
  for (const { id, engine, params, clock } of sounds) {
    const found = more(engine.explain(params, clock).steps).flatMap((m) => (m ? [m.stop] : []));
    for (const stop of found) { assert.ok(stops.has(stop), `${id}: no stop called ${stop}`); used.add(stop); }
    assert.equal(new Set(found).size, found.length, id);
    if (found.length) linked++;
  }
  assert.ok(linked > sounds.length / 2, `only ${linked} sounds have a link`);
  assert.deepEqual([...used].sort(), ['air', 'bits', 'measure', 'mic', 'noise', 'shape', 'speaker'], 'a rule no longer fits any step');
});
