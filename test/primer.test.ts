import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ShiftRegister } from '../src/engines/dac.ts';

test('every stop on the primer and the sound board page has its picture and its controls', () => {
  for (const [page, stops] of [['primer', ['air', 'shape', 'noise', 'mic', 'measure', 'rate', 'alias', 'bits', 'stairs', 'speaker', 'wire']], ['board', ['number', 'chip', 'cap', 'knob', 'amp']]] as const) {
    const html = readFileSync(`${page}/index.html`, 'utf8'), code = readFileSync(`src/${page}.ts`, 'utf8');
    assert.deepEqual([...html.matchAll(/<section class="lesson" id="(\w+)"/g)].map((m) => m[1]), [...stops]);
    for (const id of stops) assert.ok(code.includes(`'${id}'`), `${page}: nothing runs ${id}`);
  }
});

test('the sounds to follow through the board are Defender’s own', async () => {
  const { defender } = await import('../src/exhibits/defender.ts');
  const wanted = /\[((?:'[a-z-]+'(?:, )?)+)\]\.map\(find\)/.exec(readFileSync('src/board.ts', 'utf8'))![1].match(/[a-z-]+/g)!;
  for (const slug of wanted) assert.ok(defender.sounds.some((s) => s.slug === slug), slug);
});

test('the coin on the primer is fair, and new for as long as it plays', async () => {
  const { ShiftRegister } = await import('../src/engines/dac.ts');
  assert.ok(readFileSync('src/primer.ts', 'utf8').includes('new ShiftRegister(0x5eed)'));
  const coin = new ShiftRegister(0x5eed), start = [coin.high, coin.low], flips: number[] = [];
  for (let i = 0; i < 16000 * 3.5; i++) { flips.push(coin.next()); assert.ok(coin.high !== start[0] || coin.low !== start[1], `it repeats after ${i + 1} flips`); }
  const heads = flips.reduce((a, b) => a + b, 0) / flips.length;
  assert.ok(Math.abs(heads - 0.5) < 0.01, `heads ${heads}`);
  const few = flips.slice(0, 64).reduce((a, b) => a + b, 0);
  assert.ok(few > 22 && few < 42, `${few} heads in the first 64`);
});

test('every wave to swap on the home page plays the same note, and joins up with itself', async () => {
  const { CHIP_CLOCK, CHIP_WAVES, readWave } = await import('../src/engines/pacman.ts'), { streamToAudio } = await import('../src/lib/audio.ts');
  for (const [name, wave] of Object.entries(CHIP_WAVES)) {
    const audio = streamToAudio(readWave(wave, 14, 1.5 * CHIP_CLOCK), CHIP_CLOCK, 48000);
    for (let i = 0; i < 224; i++) assert.ok(Math.abs(audio[100 * 224 + i] - audio[300 * 224 + i]) < 0.01, `${name} at ${i}`);
  }
});
test('the Williams coin starts over after as many flips as the page says', () => {
  const coin = new ShiftRegister(0x5eed);
  let flips = 0;
  do { coin.next(); flips++; } while (((coin.high << 8) | coin.low) !== 0x5eed && flips < 1e5);
  assert.ok(readFileSync(new URL('../primer/index.html', import.meta.url), 'utf8').includes(`after ${flips.toLocaleString('en-US')} flips`));
});
