import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { exhibits } from '../src/exhibits/index.ts';
import { mentions, PAGES } from '../src/lib/game-links.ts';

const at = (path: string) => new URL(`../${path}`, import.meta.url);

test('every game in the museum has a name that can be linked, and a page to link to', () => {
  assert.deepEqual(Object.values(PAGES).sort(), exhibits.map((e) => e.game.id).sort());
  for (const page of Object.values(PAGES)) assert.ok(existsSync(at(`${page}/index.html`)), page);
});
test('text links the first mention of each other game, and loses nothing', () => {
  const text = 'Robotron uses Stargate’s laser. The Stargate Warp is from Defender.', cut = mentions(text, 'robotron');
  assert.equal(cut.map((c) => c.text).join(''), text);
  assert.deepEqual(cut.filter((c) => c.page).map((c) => c.page), ['stargate', 'defender']);
});
test('every paragraph that mentions a game links to its page', () => {
  for (const file of ['index.html', 'synth/index.html', 'speech/index.html', 'primer/index.html', 'board/index.html', 'blip/index.html']) {
    for (const [, inside] of readFileSync(at(file), 'utf8').matchAll(/<p(?: [^>]*)?>(.*?)<\/p>/gs)) {
      const plain = inside.replace(/<a .*?<\/a>/gs, '').replace(/<[^>]*>/g, '');
      for (const { text, page } of mentions(plain)) if (page) assert.match(inside, new RegExp(`href="(\\.\\./)?${page}/`), `${file}: ${text} in “${plain.slice(0, 60)}”`);
    }
  }
});
