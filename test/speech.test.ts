import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bitsPerSecond, encode, pack, SpeechChip, unpack, VOLUME } from '../src/engines/cvsd.ts';
import { evenOut, prepare, robotVoice, resample } from '../src/lib/voice.ts';
import { runRecipe } from '../src/recipes/runtime.ts';
import { SPEECH_RECIPE } from '../src/recipes/speech.ts';

const CLOCK = 3579545 / 4;
const rate = bitsPerSecond(CLOCK);
const voice = resample(robotVoice(48000), 48000, rate);

test('the decoder on the speech page does exactly what the chip does', () => {
  let state = 1;
  const wild = Uint8Array.from({ length: 20000 }, (_, i) => { state = (state * 16807) % 2147483647; return i % 4000 < 2000 ? state & 1 : Number(i % 60 < 30); });
  for (const bits of [encode(voice), wild]) {
    const chip = new SpeechChip();
    const { stream } = runRecipe(SPEECH_RECIPE, 40 * CLOCK, CLOCK, bits);
    assert.deepEqual(stream.values, Array.from(bits, (b) => 128 + chip.step(b) / 4));
    assert.ok(Math.abs(stream.length / CLOCK - bits.length / rate) < 0.001);
  }
});

test('a voice survives the trip through single bits', () => {
  const chip = new SpeechChip();
  let error = 0, power = 0;
  encode(voice).forEach((b, i) => { error += (chip.step(b) / 384 / VOLUME - voice[i]) ** 2; power += voice[i] ** 2; });
  assert.ok(10 * Math.log10(power / error) > 6, `${10 * Math.log10(power / error)} dB`);
});

test('bits pack into bytes and back', () => {
  const bits = encode(voice).slice(0, 800);
  assert.deepEqual(unpack(pack(bits)), bits);
});

test('silence, room noise and mouse clicks are cut from both ends', () => {
  const talk = robotVoice(48000);
  for (const noise of [0, 0.005, 0.02]) {
    let state = 1;
    const sound = Float32Array.from({ length: 48000 * 2 + talk.length }, (_, i) => {
      state = (state * 16807) % 2147483647;
      const click = i % (48000 * 2 + talk.length - 9000) < 960 && i > 100 ? 0.8 * Math.sin(i) : 0;
      return (state / 1073741824 - 1) * noise + click + 0.5 * (talk[i - 48000] ?? 0);
    });
    const extra = (prepare(sound, 48000).length - talk.length) / 48000;
    assert.ok(extra > -0.12 && extra < 0.15, `noise ${noise}: ${extra.toFixed(3)} s longer than the voice`);
  }
  assert.equal(prepare(new Float32Array(48000), 48000).length, 0);
});

test('evening out lifts the soft parts, keeps silence quiet and stays in range', () => {
  const sound = Float32Array.from({ length: 48000 }, (_, i) => Math.sin(i / 20) * (i < 16000 ? 1 : i < 32000 ? 0.15 : 0.001));
  const even = evenOut(sound, 48000);
  const peak = (from: number, to: number) => even.slice(from, to).reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  assert.ok(peak(0, 48000) <= 1 && peak(0, 48000) > 0.99);
  assert.ok(peak(20000, 30000) > 0.35, 'the soft part is louder');
  assert.ok(peak(36000, 48000) < 0.02, 'near silence stays quiet');
  assert.deepEqual(evenOut(new Float32Array(100), 48000), new Float32Array(100));
});
