import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderGWave } from '../src/engines/gwave.ts';
import { STARGATE_GWAVE } from '../src/exhibits/stargate-data.ts';
import { encodeWav, streamToAudio } from '../src/lib/audio.ts';

// Hashes of the DAC writes made by the original program running in an emulated sound board.
const golden = JSON.parse(readFileSync(new URL('./stargate-golden.json', import.meta.url), 'utf8'));
const CLOCK = 3579545 / 4;

for (const { command, params } of STARGATE_GWAVE) {
  test(`command 0x${command.toString(16)} matches the original DAC writes`, () => {
    const s = renderGWave(params, 60 * CLOCK);
    const g = golden[command];
    const h = createHash('sha256');
    for (let i = 0; i < g.hashed; i++) h.update(`${s.times[i] - s.times[0]},${s.values[i]};`);
    assert.equal(h.digest('hex'), g.sha256);
    assert.equal(s.values.length, g.writes);
  });
}

test('extreme settings still finish and stay in range', () => {
  const s = renderGWave({ wave: [0, 255], pattern: [0, 255], cycles: 32, echoes: 0, echoDecay: 15, preDecay: 32, sweepStep: -16, sweepCount: 0 }, CLOCK);
  assert.ok(s.truncated);
  assert.ok(s.values.every((v) => v >= 0 && v <= 255));
});

test('wav export has a valid header and no clipping', () => {
  const audio = streamToAudio(renderGWave(STARGATE_GWAVE[9].params, 15 * CLOCK), CLOCK, 48000);
  const wav = new DataView(encodeWav(audio, 48000));
  assert.equal(wav.getUint32(0), 0x52494646);
  assert.equal(wav.getUint32(24, true), 48000);
  assert.equal(wav.getUint32(40, true), audio.length * 2);
  assert.ok(audio.every((v) => Math.abs(v) <= 1));
});
