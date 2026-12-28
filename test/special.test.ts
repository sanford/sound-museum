import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderSlot, slotSeconds } from '../src/engines/slot.ts';
import { joust } from '../src/exhibits/joust.ts';
import { pacman } from '../src/exhibits/pacman.ts';
import { qbert } from '../src/exhibits/qbert.ts';
import { robotron } from '../src/exhibits/robotron.ts';
import { sinistar } from '../src/exhibits/sinistar.ts';
import { stargate } from '../src/exhibits/stargate.ts';

const golden = JSON.parse(readFileSync(new URL('./stargate-special-golden.json', import.meta.url), 'utf8'));
const byName = (name: string) => stargate.sounds.find((s) => s.name === name)!;

for (const [name, command] of [['Coin', 0x19], ['Fire', 0x14], ['Thrust', 0x16], ['Thrust released', 0x0f], ['Appear', 0x15],
  ['Munchie launch', 0x18], ['Human scream', 0x1a], ['Sound 1D', 0x1d], ['Free ship', 0x1e], ['Human lands', 0x1f]] as const) {
  test(`${name} matches the original DAC writes`, () => {
    const { engine, params } = byName(name);
    const s = engine.render(name.startsWith('Thrust') ? { ...params, hold: 110 } : params, 40 * stargate.clock, stargate.clock);
    const g = golden[command];
    const h = createHash('sha256');
    for (let i = 0; i < g.hashed; i++) h.update(`${s.times[i] - s.times[0]},${s.values[i]};`);
    assert.equal(h.digest('hex'), g.sha256);
    if (g.writes !== null) assert.equal(s.values.length, g.writes);
  });
}

for (const game of [robotron, joust, sinistar, qbert, pacman]) for (const [name, g] of Object.entries<{ writes: number | null; hashed: number; sha256: string }>(
  JSON.parse(readFileSync(new URL(`./${game.id}-golden.json`, import.meta.url), 'utf8')),
)) {
  test(`${game.title} ${name} matches the original DAC writes`, () => {
    const { engine, params } = game.sounds.find((s) => s.name === name)!;
    // Sinistar's hum never ends by itself
    const s = engine.render(game === sinistar && name === 'Sound 05' ? { ...params, hold: 400 } : params, 40 * game.clock, game.clock);
    const h = createHash('sha256');
    for (let i = 0; i < g.hashed; i++) h.update(`${s.times[i] - s.times[0]},${s.values[i]};`);
    assert.equal(h.digest('hex'), g.sha256);
    if (g.writes !== null) assert.equal(s.values.length, g.writes);
  });
}

test('every sound survives every slider at both ends', () => {
  for (const { name, engine, params } of [...stargate.sounds, ...robotron.sounds, ...joust.sounds, ...sinistar.sounds, ...qbert.sounds, ...pacman.sounds]) {
    for (const s of engine.sliders) for (const v of [s.min, s.max]) {
      const out = engine.render({ ...params, [s.key]: v }, 2 * stargate.clock, stargate.clock);
      assert.ok(out.length <= 2.5 * stargate.clock, `${name}: ${s.key}=${v} ran too long`);
      assert.ok(out.values.every((x) => x >= 0 && x < 256), `${name}: ${s.key}=${v} out of range`);
    }
  }
});

test('the Warp restarts 128 times and lasts 160 video frames', () => {
  const { engine, params } = byName('Warp');
  const s = engine.render(params, 30 * stargate.clock, stargate.clock);
  assert.equal(s.truncated, false);
  assert.ok(Math.abs(s.length / stargate.clock - 160 / 60.096) < 0.001);
});

test('time slots stop every sound on time', () => {
  for (const { name, engine, params, slot } of [...stargate.sounds, ...robotron.sounds, ...joust.sounds, ...sinistar.sounds, ...qbert.sounds, ...pacman.sounds]) {
    if (!slot) continue;
    const s = renderSlot(engine, params, slot, stargate.clock);
    assert.ok(Math.abs(s.length / stargate.clock - slotSeconds(slot)) < 1e-9, name);
    assert.ok(s.times.length > 0 && s.times.every((t, i) => t <= s.length && (i === 0 || t >= s.times[i - 1])), name);
  }
});

test('Q*bert’s voices say what the game’s own program sent the voice chip', async () => {
  const { randomSpeech } = await import('../src/engines/voicebox.ts');
  // Logged from the emulated sound board by qbert-voices.mjs, with the same random numbers to start from
  const LOGGED: [count: number, seed: number, said: string][] = JSON.parse(readFileSync(new URL('./qbert-voices-golden.json', import.meta.url), 'utf8'));
  for (const [count, seed, said] of LOGGED) assert.equal([...randomSpeech(count, seed)].map(([code, pitch]) => `${code}.${pitch}`).join(' '), said);
});
