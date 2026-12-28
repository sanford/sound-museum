import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planRows, rowBars } from '../src/lib/rows.ts';

const RATE = 48000;
const tone = (hz: number, seconds = 1) => Float32Array.from({ length: seconds * RATE }, (_, i) => Math.sin((2 * Math.PI * hz * i) / RATE));

test('a row holds about four and a half waves of a steady note', () => {
  for (const hz of [150, 440, 900]) {
    const waves = (planRows(tone(hz), RATE).wide * hz) / RATE;
    assert.ok(waves > 4 && waves < 5, `${hz} Hz: ${waves}`);
  }
});

test('a bar keeps the farthest point of its slice, so a fast wave is not averaged away', () => {
  const bars = rowBars(tone(3000), 0, 4800, 50);
  assert.ok(bars.every((v) => Math.abs(v) > 0.9));
});

test('a row past the end of the sound is flat', () => assert.deepEqual(rowBars(tone(440, 0.1), RATE, 480, 4), [0, 0, 0, 0]));
