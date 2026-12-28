import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { look } from '../src/exhibits/index.ts';
import { BY_HAND, excerpt } from '../src/lib/by-hand.ts';
import { footer, MENU, menu } from '../tools/menu.ts';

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
test('every page has the shared menu and footer, with its own place marked', () => {
  for (const [folder, name] of [['', undefined], ['board', 'What is sound?'], ...MENU.flatMap(([item, , pages]) => pages.map((p) => [p, item]))] as [string, string | undefined][]) {
    const html = readFileSync(new URL(`../${folder && `${folder}/`}index.html`, import.meta.url), 'utf8');
    assert.equal(html.split('<!-- menu -->').length, 2, folder);
    assert.equal(html.split('<!-- footer -->').length, 2, folder);
    for (const [, to] of footer(folder).matchAll(/href="(?!https:)([^"#]+)"/g)) assert.ok(existsSync(new URL(`../${folder && `${folder}/`}${to}index.html`, import.meta.url)), `${folder}: ${to}`);
    const marked = [...menu(folder).matchAll(/aria-current="[^"]+"[^>]*>([^<]+)</g)].map((m) => m[1]);
    assert.deepEqual(marked, name ? [name] : [], folder);
  }
  assert.ok(menu('primer').includes('<a aria-current="page" href="../primer/">'));
  assert.ok(menu('board').includes('<a aria-current="true" href="../primer/">'));
  assert.ok(menu('').includes('<a href="#games">'));
});
