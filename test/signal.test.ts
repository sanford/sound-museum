import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atRate, folded, power, round, smooth, stacked } from '../src/lib/signal.ts';
import { CORNERS, current, follow, GAIN, ROOM, SHARE, voltage } from '../src/lib/circuit.ts';

const TURN = 2 * Math.PI, near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not within ${by} of ${b}`);
const loud = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
const tone = (hz: number, rate = 48000, seconds = 0.2) => Float32Array.from({ length: rate * seconds }, (_, i) => Math.sin((TURN * hz * i) / rate));

test('the smooth curve through the samples is the wave that was measured', () => {
  for (const hz of [300, 1000, 2400, 3500]) for (let t = 0; t < 20; t += 0.13) near(smooth((k) => Math.sin((TURN * hz * k) / 8000 + 0.5), t), Math.sin((TURN * hz * t) / 8000 + 0.5), 0.02, `${hz} Hz`);
});

test('a tone past half the rate gives the same samples as the pitch it folds to', () => {
  assert.deepEqual([1100, 3950, 4100, 6000, 7850].map((hz) => folded(hz, 8000)), [1100, 3950, 3900, 2000, 150]);
  for (let hz = 200; hz <= 7850; hz += 150) {
    const f = folded(hz, 8000), flip = hz > 4000 ? -1 : 1;
    for (let k = 0; k < 40; k++) near(Math.sin((TURN * hz * k) / 8000), flip * Math.sin((TURN * f * k) / 8000), 1e-9, `${hz} Hz`);
  }
});

test('measuring at a lower rate keeps what is below half of it, and loses the rest', () => {
  const there = (hz: number, rate: number) => loud(atRate(atRate(tone(hz), 48000, rate), rate, 48000).subarray(2000, 7000)) / loud(tone(hz));
  near(there(1000, 8000), 1, 0.02); near(there(3000, 8000), 1, 0.05);
  for (const hz of [4600, 6000, 9000]) assert.ok(there(hz, 8000) < 0.03, `${hz} Hz is still there`);
  near(there(900, 44100), 1, 0.02);
});

test('bits double the levels, and a stack of smooth waves nears a square', () => {
  for (const bits of [1, 2, 4, 8]) assert.equal(new Set(Array.from({ length: 5001 }, (_, i) => round(i / 2500 - 1, bits))).size, 2 ** bits);
  assert.equal(round(5, 8), 1);
  near(stacked(0.25, 1), 4 / Math.PI, 1e-9); near(stacked(0.25, 20), 1, 0.02); near(stacked(0.6, 20), -1, 0.06);
  near(power(1).volts * power(1).amps, 1, 1e-9); near(power(1).volts, 2.83, 0.01);
});

test('the sound board page says what follows from its parts', () => {
  assert.equal(voltage(0), 5); near(voltage(255), 0.02, 0.001);
  near(current(255) * 1000, 1.5, 0.02); near(GAIN, 101, 1e-9);
  near(CORNERS.C14, 25, 0.2); near(CORNERS.C29, 1.5, 0.05); assert.ok(SHARE > 0.08 && SHARE < 0.1); near(ROOM, 0.26, 0.01);
  const clock = 894886, times: number[] = [], values: number[] = [];
  for (let i = 0; i < 400; i++) { times.push(i * 1017); values.push(i % 2 ? 0 : 255); }
  const at = (knob: number) => follow({ times, values, length: 400 * 1017, truncated: false }, clock, 48000, knob), low = at(0.2), high = at(0.8);
  const mean = (a: Float32Array) => a.reduce((s, v) => s + v, 0) / a.length;
  near(mean(low.volts), 2.5, 0.1); near(mean(low.centered), 0, 0.05); near(mean(low.speaker), 0, 0.1);
  assert.ok(low.volts[5] < 0.1, 'a big number gives a low voltage');
  assert.equal(low.flat, 0); assert.ok(high.flat > 0.5);
});
