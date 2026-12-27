import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exhibits } from '../src/exhibits/index.ts';
import { loopPoints, streamToAudio } from '../src/lib/audio.ts';
import { pitchedShare, tooQuick, trackPitch } from '../src/lib/pitch.ts';
import { measurePeaks } from '../src/lib/scope.ts';

const RATE = 48000;
const sounds = exhibits.flatMap(({ game }) => game.sounds.filter((s) => !s.engine.recording).map((s) => ({ ...s, id: `${game.id} ${s.name}`, clock: game.clock })));
const tone = (hz: number, seconds = 0.5) => Float32Array.from({ length: seconds * RATE }, (_, i) => Math.sin((2 * Math.PI * hz * i) / RATE));

test('plain tones are heard at their own pitch', () => {
  for (const hz of [60, 110, 440, 1000, 3000, 6000]) {
    const audio = tone(hz);
    const track = trackPitch(audio, RATE, 0, audio.length, 50);
    assert.ok(track.length > 35, `${hz}: ${track.length}`);
    for (const p of track) assert.ok(Math.abs(p.hz / hz - 1) < 0.02, `${hz} heard as ${p.hz}`);
  }
});

test('the line matches the pitches that wavetable sounds are made from', () => {
  let right = 0, heard = 0;
  for (const { engine, params, clock } of sounds) for (const { title, picture, render } of engine.explain(params, clock).steps) {
    if (!/^(Slide it|Run|Make it jump|Bend it)/.test(title) || typeof picture === 'string' || !('pitch' in picture)) continue;
    const audio = streamToAudio(render(30 * clock, clock), clock, RATE);
    const total = picture.pitch.reduce((sum, [, ticks]) => sum + ticks, 0);
    const track = trackPitch(audio, RATE, 0, audio.length, 200);
    for (const { at, hz } of track) {
      const place = (at / (audio.length - RATE * 0.02)) * total;
      let i = 0;
      for (let t = 0; i < picture.pitch.length - 1 && t + picture.pitch[i][1] < place; i++) t += picture.pitch[i][1];
      if ([-1, 0, 1].some((n) => picture.pitch[i + n]?.[0] && Math.abs(picture.pitch[i + n][0] / hz - 1) < 0.06)) right++;
    }
    heard += track.length;
  }
  assert.ok(heard > 5000 && right / heard > 0.87, `${right} of ${heard}`);
});

test('noise is never given a pitch', () => {
  let checked = 0;
  for (const { id, engine, params, clock } of sounds) {
    if (!/^(random (noise|clicks)|a deep, steady rumble|noise, fading|crackles|a quick burst|two quick bursts|bursts of)/.test(engine.explain(params, clock).gist)) continue;
    const audio = streamToAudio(engine.render(params, 10 * clock, clock), clock, RATE);
    const share = pitchedShare(audio, trackPitch(audio, RATE, 0, audio.length, 500), 500);
    assert.ok(share < 0.12, `${id}: ${share}`);
    checked++;
  }
  assert.ok(checked > 25, `${checked}`);
});

test('zooming in shows single waves, and measuring is the same with or without the shortcut', () => {
  const audio = tone(440, 3);
  const peaks = measurePeaks(audio, 350, 48000, 48000 + 0.01 * RATE);
  const middles = peaks.map(([lo, hi]) => (lo + hi) / 2);
  const waves = middles.filter((v, i) => i && middles[i - 1] < 0 && v >= 0).length;
  assert.ok(waves === 4 || waves === 5, `${waves}`); // 4.4 waves of 440 Hz fit in 10 ms
  const noise = Float32Array.from({ length: 5000 }, (_, i) => Math.sin(i * i));
  for (const [x, [lo, hi]] of measurePeaks(noise, 7, 100, 4900).entries()) {
    const from = Math.floor(100 + (x * 4800) / 7) - 1, to = Math.floor(100 + ((x + 1) * 4800) / 7);
    assert.deepEqual([lo, hi], [Math.min(...noise.slice(from, to)), Math.max(...noise.slice(from, to))]);
  }
});

test('a siren too quick for the view says so, and shows its slides once zoomed in', () => {
  const siren = sounds.find((s) => s.id === 'robotron Sound 31')!;
  const audio = streamToAudio(siren.engine.render(siren.params, 30 * siren.clock, siren.clock), siren.clock, RATE);
  assert.ok(tooQuick(trackPitch(audio, RATE, 0, audio.length, 500)));
  const near = trackPitch(audio, RATE, RATE, 1.5 * RATE, 500);
  assert.ok(!tooQuick(near) && near.length > 400);
});

test('a loop holds whole waves, so it joins up and keeps its pitch', () => {
  const audio = tone(440);
  const [from, to] = loopPoints(audio, 5000, 5700);
  assert.ok(from >= 5000 && to <= 5700);
  const waves = ((to - from) * 440) / RATE;
  assert.ok(waves > 4 && Math.abs(waves - Math.round(waves)) < 0.01, `${waves}`);
  assert.deepEqual(loopPoints(audio, 5000, 5060), [5000, 5060]); // less than one wave
});
