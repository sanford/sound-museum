import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderGWave } from '../src/engines/gwave.ts';
import { smoothWave } from '../src/engines/smooth.ts';
import { WAVES, STARGATE_GWAVE } from '../src/exhibits/stargate-data.ts';

test('smooth curves pass through the original samples', () => {
  for (const [name, table] of Object.entries(WAVES)) {
    const curve = smoothWave(table, table.length * 16);
    table.forEach((v, i) => assert.ok(Math.abs(curve[i * 16] - v) < 0.001, `${name} sample ${i}`));
  }
});

test('the 72-sample table really is a sine', () => {
  smoothWave(WAVES.sine72, 72).forEach((v, i) => {
    const sine = 127 + 127 * Math.sin((2 * Math.PI * (i + 1)) / 72);
    assert.ok(Math.abs(v - sine) <= 1.5);
  });
});

test('smooth sounds last as long as the originals', () => {
  const limit = (60 * 3579545) / 4;
  for (const { command, params } of STARGATE_GWAVE) {
    const exact = renderGWave(params, limit);
    const smooth = renderGWave({ ...params, smooth: 1 }, limit);
    assert.ok(Math.abs(exact.length - smooth.length) < 1, `command ${command}`);
    assert.ok(smooth.values.every((v) => v >= 0 && v < 256));
  }
});
