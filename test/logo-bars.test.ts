import assert from 'node:assert/strict';
import { test } from 'node:test';
import { look } from '../src/exhibits/index.ts';
import { streamToAudio } from '../src/lib/audio.ts';
import { BARS, logoBars, TOUR } from '../src/lib/logo-bars.ts';

test('a smooth wave draws the logo: five bars up, then five down', () => {
  const audio = Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * 220 * i) / 48000));
  const bars = logoBars(audio, 6);
  assert.equal(bars.length, 6 * BARS);
  bars.forEach((v, i) => assert.ok(i % BARS < 5 ? v > 0 : v < 0, `bar ${i} is ${v}`));
});

test('silence draws flat bars', () => assert.ok(logoBars(new Float32Array(4800), 4).every((v) => v === 0)));

test('every sound on the home page tour has waves to draw', () => {
  for (const [id, name] of TOUR) {
    const { game, sound } = look(id, name);
    const bars = logoBars(streamToAudio(sound.engine.render(sound.params, 2 * game.clock, game.clock), game.clock, 48000), 20);
    assert.ok(bars.filter((v) => Math.abs(v) > 0.2).length > 20, `${id}: ${name}`);
    assert.ok(bars.every((v) => Math.abs(v) <= 1), name);
  }
});
