import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disk, find, listing, loadable, place, receive, send } from '../src/basic.ts';
import { emacs } from '../src/lib/emacs.ts';
import { asCode, command } from '../src/lib/typed.ts';
import { LISTINGS, program } from '../src/listings.ts';
import { runRecipe, RecipeError } from '../src/recipes/runtime.ts';
import { SIMPLE } from '../src/recipes/simple.ts';
import { statements } from '../src/recipes/statements.ts';

const CLOCK = 3579545 / 4;
const run = (code: string, line?: number) => runRecipe(code, 30 * CLOCK, CLOCK, [], line);
const seconds = (code: string, line?: number) => run(code, line).stream.length / CLOCK;
const fails = (code: string, message: string | RegExp, line?: number, at?: number) => assert.throws(() => run(code, at), (e: RecipeError) => {
  if (typeof message === 'string') assert.equal(e.message, message); else assert.match(e.message, message);
  assert.equal(e.line, line);
  return true;
});

test('every simple word works as shown, and with nothing in its brackets', () => {
  for (const { name, example } of SIMPLE) {
    assert.ok(example.startsWith(`${name}(`));
    for (const code of [example, name === 'play' ? "play('C')" : `${name}()`]) assert.ok(seconds(code) > 0.1, code);
  }
  assert.ok(Math.abs(seconds('beep(440, 0.5)') - 0.5) < 0.001);
  assert.ok(Math.abs(seconds('zap(1600, 100, 0.5)') - 0.5) < 0.01);
  assert.ok(Math.abs(seconds('boom(2)') - 2) < 0.1);
  assert.ok(seconds('tone(square, { hz: 440 })') > 0.2, 'a note with no length can be heard');
});

test('play is in tune', () => {
  const rises = ({ stream: { values } }: ReturnType<typeof run>) => values.filter((v, i) => i && v > values[i - 1]).length;
  assert.equal(rises(run("play('A', 1)")), 440); // 440 waves: the first starts high, and the end goes back up to the middle
  assert.ok(Math.abs(rises(run("play('C5', 1)")) - 522) <= 1);
  assert.equal(run("play('c - c')").stream.length, run("play('C - C')").stream.length);
});

test('one line can be heard by itself, with everything before it still true', () => {
  const code = 'const high = 900\nbeep(200, 1)\nzap(high, 100, 0.5)\nbeep(300, 2)';
  const { stream } = run(code, 2);
  assert.ok(Math.abs((stream.length - stream.times[0]) / CLOCK - 0.5) < 0.01);
  assert.equal(run(code, 0).stream.times.length, 0, 'a line that makes no sound');
  const loop = 'for (const hz of [200, 300]) {\n  beep(hz)\n}\nbeep(100)';
  for (const line of [0, 1, 2]) assert.ok(Math.abs(seconds(loop, line) - 0.4) < 0.001, `line ${line} plays the whole loop`);
  assert.throws(() => run('beep()\nrepeat(3, () => {', 1), { unfinished: true });
});

test('a program is divided where it should be', () => {
  const parts = (code: string) => statements(code).map((s) => `${s.from}-${s.to}${s.error ? '!' : ''}`).join(' ');
  assert.equal(parts('beep()\n\nzap()'), '0-0 2-2');
  assert.equal(parts('for (const a of [1])\n  beep()\nzap()'), '0-1 2-2');
  assert.equal(parts('if (1) {\n  beep()\n}\nelse {\n  zap()\n}'), '0-5');
  assert.equal(parts("play('( (')\nbeep() // {"), '0-0 1-1');
  assert.equal(parts('beep()\nbeep 440 5\nzap()'), '0-0 1-1! 2-2');
});

test('mistakes get help', () => {
  fails('beep()\nzpa(3)', 'I don’t know “zpa”. Did you mean zap?', 2);
  fails('wobbleplex()', 'I don’t know “wobbleplex”.', 1);
  fails('beep()\n\nzap(900', 'Something is not finished. Is a ) or a } missing?', 3);
  fails('beep(0)', /hz is 0/, 1);
  fails('beep()\nbeep("loud")', 'hz needs to be a number', 2);
  fails('const a = 1\na = 2', /Make it with let/, 2);
});

test('BASIC habits turn into code', () => {
  for (const [typed, code] of [
    ['beep 440', 'beep(440)'], ['BEEP 440, 0.5', 'beep(440, 0.5)'], ['ZAP', 'zap()'], ['  boom 2 // big', '  boom(2) // big'], ["PLAY 'C E G'", "play('C E G')"],
    ['zap(900, 200', 'zap(900, 200)'], ['beep(max(200, 300)', 'beep(max(200, 300))'], ['beep(440)', 'beep(440)'],
    ['const beep = 4', 'const beep = 4'], ['beep = 4', 'beep = 4'], ['tone(sine, {', 'tone(sine, {'], ['zap(', 'zap('], ['// beep 440', '// beep 440'], ['', ''],
  ]) assert.equal(asCode(typed), code);
});

test('commands are told apart from code', () => {
  assert.deepEqual(command('LOAD "DEFENDER FIRE"'), { name: 'load', text: 'DEFENDER FIRE' });
  assert.deepEqual(command('load warp'), { name: 'load', text: 'warp' });
  assert.equal(command('new')?.name, 'new');
  assert.equal(command('RUN')?.name, 'run');
  for (const code of ['new Map()', 'run(3)', 'loader()', 'const load = 3', 'beep()']) assert.equal(command(code), undefined, code);
});

test('every sound but the spoken lines loads, and plays as it does on its own page', () => {
  assert.equal(disk.length - loadable.length, 6);
  for (const d of loadable) {
    assert.equal(find(`${d.game.title} ${d.sound.name}`), d);
    const mine = run(listing(d)).stream, own = runRecipe(d.sound.recipes(d.sound.params)[0].code, 30 * CLOCK, CLOCK).stream;
    assert.ok(mine.values.length);
    assert.deepEqual(mine.values, own.values, d.sound.name);
    assert.ok(statements(listing(d)).every((s) => !s.error), `${d.sound.name} divides into parts that make sense`);
  }
  assert.equal(find('WARP')?.game.id, 'stargate');
  assert.equal(find('nonsense'), undefined);
  assert.equal(find('defender'), undefined, 'a game is not one sound');
});

test('a sound goes from its page to the BLIP-64 page, with any changes, once', () => {
  const kept = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) } });
  assert.equal(new Set(loadable.map(place)).size, loadable.length, 'every sound has an address of its own');
  const [warp, fire] = [find('WARP')!, find('defender fire')!];
  send(warp, 'beep()');
  assert.deepEqual(receive(place(warp)), { found: warp, changed: '// Stargate: Warp\nbeep()' });
  assert.equal(receive(place(warp))!.changed, undefined);
  send(warp, 'beep()');
  assert.equal(receive(place(fire))!.changed, undefined, 'changes to one sound never reach another');
  send(warp, warp.sound.recipes(warp.sound.params)[0].code);
  assert.equal(kept.size, 0);
  assert.equal(receive('#stargate/nothing'), undefined);
  assert.equal(receive('#sinistar/i-hunger'), undefined);
});

test('Emacs keys move, cut and bring back', () => {
  const press = emacs();
  let text = 'beep(440)\nzap(900, 200)\nboom()', at = 14;
  const key = (name: string, from = at, to = at) => {
    const [mod, k] = name.split('-'), code = { '<': 'Comma', '>': 'Period', Backspace: 'Backspace' }[k] ?? `Key${k.toUpperCase()}`;
    const edit = press({ key: k, code, ctrlKey: mod === 'C', altKey: mod === 'M', metaKey: false, shiftKey: '<>'.includes(k) }, text, from, to);
    if (!edit) return;
    if (edit.text !== undefined) { text = text.slice(0, edit.from) + edit.text + text.slice(edit.to); at = edit.from + edit.text.length; }
    if (edit.at !== undefined) at = edit.at;
  };
  key('C-a'); assert.equal(at, 10);
  key('C-e'); assert.equal(at, 23);
  key('C-a'); key('M-f'); assert.equal(at, 13);
  key('M-f'); assert.equal(at, 17);
  key('M-b'); assert.equal(at, 14);
  key('C-k'); assert.equal(text, 'beep(440)\nzap(\nboom()');
  key('C-k'); assert.equal(text, 'beep(440)\nzap(boom()');
  key('C-y'); assert.equal(text, 'beep(440)\nzap(900, 200)\nboom()', 'cuts in a row come back together');
  key('M-<'); assert.equal(at, 0);
  key('M-d'); assert.equal(text.slice(0, 5), '(440)');
  key('M->'); assert.equal(at, text.length);
  key('C-y'); assert.ok(text.endsWith('boom()beep'));
  key('M-Backspace'); assert.ok(text.endsWith('boom()'));
  key('C-w', 0, 5); assert.equal(text[0], '\n');
  key('C-y'); assert.equal(text.slice(0, 6), '(440)\n');
  key('C-k'); at = 0; key('C-k'); at = 1; key('C-y'); assert.equal(text.slice(0, 7), '\n(440)z', 'cuts in different places stay apart');
  text = '(440)\n'; at = 5;
  key('C-o'); assert.deepEqual([text.slice(0, 7), at], ['(440)\n\n', 5]);
  assert.equal(press({ key: 'f', code: 'KeyF', ctrlKey: true, altKey: false, metaKey: false, shiftKey: false }, text, 0, 0), undefined, 'the Mac does this one');
  assert.equal(press({ key: 'a', code: 'KeyA', ctrlKey: false, altKey: false, metaKey: true, shiftKey: false }, text, 0, 0), undefined);
});

test('every listing plays, fits on a screen, and changes when it is broken', () => {
  for (const l of LISTINGS) {
    const code = program(l), lines = code.split('\n'), { stream } = run(code), length = stream.length / CLOCK;
    assert.ok(lines.length <= 12 && lines.every((s) => s.length <= 56), `${l.name} is short`);
    assert.ok(length > 0.5 && length < 15 && !stream.truncated, `${l.name} lasts ${length} s`);
    assert.equal(l.code.split(l.change[0]).length, 2, `${l.name} says exactly what to change`);
    const broken = run(program({ ...l, code: l.code.replace(...l.change) })).stream;
    assert.ok(broken.length / CLOCK < 16 && !broken.truncated, `${l.name} broken lasts ${broken.length / CLOCK} s`);
    assert.notDeepEqual(broken.values.concat(broken.times), stream.values.concat(stream.times), `${l.name} sounds different`);
    assert.equal(find(l.name), undefined, `${l.name} is not also a museum sound`);
  }
});
