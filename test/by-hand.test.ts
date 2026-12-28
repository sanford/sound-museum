import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { look } from '../src/exhibits/index.ts';
import { BY_HAND, excerpt } from '../src/lib/by-hand.ts';

const page = readFileSync(new URL('../synth/index.html', import.meta.url), 'utf8');

test('every stage shows real lines from the program it names', () => {
  for (const { id, game, sound, lines } of BY_HAND) {
    const s = look(game, sound).sound, program = s.recipes(s.params)[0].code, all = program.split('\n').map((l) => l.trim());
    for (const l of excerpt(program, lines)) assert.ok(l.trim() === '…' || all.includes(l.trim()), l);
    assert.ok(page.includes(`id="how-${id}"`), id);
  }
});
test('nothing on the synth page shares a name, and every link inside it goes somewhere', () => {
  const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, to] of page.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(to), to);
});
test('every page marks its own place in the menu', () => {
  for (const [folder, name] of [['synth', 'Synth'], ['blip', 'BLIP-64'], ['speech', 'Speech chip'], ['primer', 'How sound works'], ...['defender', 'stargate', 'robotron', 'joust', 'sinistar', 'qbert', 'pacman'].map((g) => [g, 'Games'])]) {
    const marked = [...readFileSync(new URL(`../${folder}/index.html`, import.meta.url), 'utf8').matchAll(/aria-current="[^"]+"[^>]*>([^<]+)</g)].map((m) => m[1]);
    assert.deepEqual(marked, [name], folder);
  }
});
