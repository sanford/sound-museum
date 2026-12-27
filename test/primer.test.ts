import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('every stop on the primer and the sound board page has its picture and its controls', () => {
  for (const [page, stops] of [['primer', ['air', 'shape', 'mic', 'measure', 'rate', 'alias', 'bits', 'stairs', 'speaker', 'wire']], ['board', ['number', 'chip', 'cap', 'knob', 'amp']]] as const) {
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
