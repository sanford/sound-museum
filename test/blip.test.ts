import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disk, find, listing, loadable, place, receive, send } from '../src/basic.ts';
import { emacs } from '../src/lib/emacs.ts';
import { asCode, command } from '../src/lib/typed.ts';
import { fileName, nameOf, programs, put, remove, saved, tidy } from '../src/saved.ts';
import { LISTINGS, program } from '../src/listings.ts';
import { blocks } from '../src/recipes/blocks.ts';
import { asJavaScript } from '../src/recipes/names.ts';
import { runRecipe, RecipeError } from '../src/recipes/runtime.ts';
import { CHANGES, SIMPLE } from '../src/recipes/simple.ts';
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
  assert.deepEqual(command('SAVE "MY LASER"'), { name: 'save', text: 'MY LASER' });
  assert.deepEqual(command('save'), { name: 'save', text: '' });
  for (const code of ['save = 3', 'load.play()', 'load = zap()', 'new Map()', 'run(3)', 'loader()', 'const load = 3', 'beep()']) assert.equal(command(code), undefined, code);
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

const wave = (code: string) => { const { times, values, length } = run(code).stream; return { length: Math.round(length), wave: times.map((t, i) => [Math.round(t), values[i]]) }; };
/** The same length and number of waves. Two beeps in a row carry on one wave, and a repeated one starts it again, so the levels may differ. */
const same = (a: string, b: string) => {
  const [x, y] = [a, b].map((code) => { const { values, length } = run(code).stream; return { length: length / CLOCK, waves: values.filter((v, i) => i && v > 128 && values[i - 1] <= 128).length }; });
  assert.ok(Math.abs(x.length - y.length) < 0.001 && Math.abs(x.waves - y.waves) <= 4, `${a}\nis ${JSON.stringify(x)}, not ${JSON.stringify(y)} as\n${b}`);
};

test('everything a sound can do works as shown', () => {
  for (const { name, example, code } of CHANGES) {
    assert.ok(example.includes(`.${name}(`) && code.startsWith(`${name}(`));
    assert.ok(seconds(example) > 0.1, example);
  }
  same('beep(300).repeat(3)', 'beep(300)\nbeep(300)\nbeep(300)');
  same('beep(300).then(zap()).then(rest(0.1))', 'beep(300)\nzap()\nrest(0.1)');
  assert.ok(Math.abs(seconds('zap(900, 200, 1).faster(4)') - 0.25) < 0.001);
  assert.ok(Math.abs(seconds('zap(900, 200, 1).slower()') - 2) < 0.001);
  assert.equal(seconds('beep().repeat(0)'), 0);
  const steps = 'sound([[10, 100], [20, 200], [30, 300]])';
  assert.deepEqual(wave(`${steps}.backwards()`).wave, [[0, 30], [300, 20], [500, 10], [600, 128]]);
  assert.deepEqual(wave(`${steps}.map((level, along) => level + 3 * along)`).wave, [[0, 10], [100, 21], [300, 32]]);
  const size = (code: string) => run(code).stream.values.reduce((most, v) => Math.max(most, Math.abs(v - 128)), 0);
  assert.equal(size('beep().quieter(4)'), 32);
  assert.equal(size('beep().quieter(4).louder(100)'), 128);
  assert.ok(size('beep().map((level) => level * 1000)') <= 128);
  assert.equal(run('beep().quieter()').loud, true);
  assert.equal(run('beep().faster()').loud, undefined);
});

test('a sound with a name is quiet until it is used', () => {
  assert.equal(seconds('laser = zap()'), 0);
  assert.equal(seconds('const laser = zap() // later'), 0);
  same('laser = zap()\nlaser', 'zap()');
  same('laser = zap()\nlaser\nlaser // again\nlaser.play()', 'zap().repeat(3)');
  same('laser = zap()\nbeep()\nlaser.repeat(2)', 'beep()\nzap()\nzap()');
  same('a = beep(300)\nb = a.then(a).faster(2)\na\nb', 'beep(300)\nbeep(300).repeat(2).faster(2)');
  same('laser = zap()\nlaser = beep()\nlaser', 'beep()');
  same('gap = 0.1\ngap = gap * 2\nbeep()\nrest(gap)', 'beep()\nrest(0.2)');
  same('laser = zap()\nrepeat(2, () => {\n  laser\n})', 'zap()\nzap()');
  same('laser = zap()\nfor (const x of [1, 2])\n  laser', 'zap()\nzap()');
  same('laser = zap()\nlaser\n  .repeat(3)\n  .faster(2)', 'zap().repeat(3).faster(2)');
  same('function twice(s) {\n  s\n  s\n}\ntwice(beep())', 'beep()\nbeep()');
  same('repeat(2, () => {\n  const b = beep()\n  b.faster(2)\n})', 'beep().faster(2).repeat(2)');
  same('beep', 'beep()');
  same('function step(hz) { beep(hz) }\n// hz is the pitch\nhz = 300\nstep(hz)', 'beep(300)');
  same('let a, gap\ngap = 0.2\nbeep()\nrest(gap)', 'beep()\nrest(0.2)');
  same('function step(hz) { beep(hz) }\nfor (hz of [200, 300]) step(hz)', 'beep(200)\nbeep(300)');
  same('const list = [\n  300,\n  400\n]\nconst options = {\n  list\n}\nfor (const hz of options.list) beep(hz)', 'beep(300)\nbeep(400)');
  const { stream } = run('laser = zap()\nbeep(300, 1)\nlaser', 2);
  assert.ok(Math.abs((stream.length - stream.times[0]) / CLOCK - 0.3) < 0.001, 'one line by itself');
});

test('lists make sounds too', () => {
  same('[440, 550].map(beep)', 'beep(440)\nbeep(550)');
  same('sweep(200, 400, 3).map(hz => beep(hz, 0.1))', 'beep(200, 0.1)\nbeep(300, 0.1)\nbeep(400, 0.1)');
});

test('mistakes with dots get help on the right line', () => {
  fails('laser = zap()\nlaser.backwrds()', 'Nothing here can do “.backwrds”. Did you mean .backwards?', 2);
  fails('beep().wobbleplex()', 'Nothing here can do “.wobbleplex”.', 1);
  fails('laser = zap()\n\nlasr', 'I don’t know “lasr”.', 3);
  fails('repeat(3, beep())', /put a dot after it/, 1);
  fails('beep().then(3)', /then needs another sound/, 1);
  fails('beep().map(3)', /map needs to know/, 1);
  fails('beep().faster(0)', /faster is 0/, 1);
  for (const [typed, code] of [['laser.backwards', 'laser.backwards()'], ['laser.faster 2', 'laser.faster(2)'], ['beep(440).repeat 3 // three', 'beep(440).repeat(3) // three'], ['laser.steps', 'laser.steps'], ['laser.faster(2)', 'laser.faster(2)']]) assert.equal(asCode(typed), code);
});

test('repeat and cut take a block', () => {
  same('repeat(3) {\n  beep()\n  rest(0.1)\n}', 'repeat(3, () => {\n  beep()\n  rest(0.1)\n})');
  same('repeat(3, i) { beep(200 + i * 50) }', 'beep(200)\nbeep(250)\nbeep(300)');
  same('repeat(2) {\n  repeat(max(1, 3), n) { beep(200 + n) }\n}\n[440].map(beep)', '[200, 201, 202, 200, 201, 202, 440].map(beep)');
  same('cut(6) { beep(440, 5) }', 'cut(6, () => beep(440, 5))');
  same('laser = zap()\nrepeat(2) {\n  laser\n}', 'zap()\nzap()');
  same('if (1) repeat(2) { beep() } else zap()', 'beep()\nbeep()');
  same('repeat (2)  { // twice }\n  beep()\n}', 'beep()\nbeep()');
  same('sweep(200, 400, 3, hz) { beep(hz) }', '[200, 300, 400].map(beep)');
  same('sweep(1, 2, 2, a) {\n  sweep(200, 300, 2, hz) {\n    beep(hz * a)\n  }\n}\nbeep(100)', '[200, 300, 400, 600, 100].map(beep)');
  same('notes = [200, 300]\nfor (hz of notes) {\n  beep(hz)\n}\nfor (n of [400, 500]) beep(n)', '[200, 300, 400, 500].map(beep)');
  same('let hz = 1\nfor (hz of [200, 300]) { }\nbeep(hz)', 'beep(300)');
  fails('beep()\nsweep(200, 400, 3, hz) {\n  beep(hx)\n}', /I don’t know “hx”/, 3);
  for (const code of ['repeat(3, () => { beep() })','for (const a of sweep(1, 2, 3)) { }', 'x = sweep(1, 2, 3)',  "play('repeat(3) {')", '// repeat(3) { }', 'function repeat(n) { }', 'beep().repeat(3)', 'cut(4, beep)', 'repeat(3', 'x.repeat(3) { }']) assert.equal(blocks(code), code);
  const code = 'repeat(2) {\n  beep()\n}\nzap(900, 200)';
  assert.equal(blocks(code).split('\n').length, 4, 'lines keep their places');
  assert.deepEqual(statements(code).map((s) => [s.from, s.to, !!s.error]), [[0, 2, false], [3, 3, false]]);
  fails('repeat(2) {\n  beep()\n  zpa()\n}', 'I don’t know “zpa”. Did you mean zap?', 3);
  fails('beep()\nrepeat(2) {\n  beep()', 'Something is not finished. Is a ) or a } missing?', 2);
  fails('beep()\nrepeat(3)', /repeat needs something to do/, 2);
  for (const [typed, made] of [['repeat 10', 'repeat(10) {'], ['REPEAT(10)', 'repeat(10) {'], ['  repeat 4 { // four', '  repeat(4) { // four'], ['repeat(4) {', 'repeat(4) {'], ['repeat(4, i) {', 'repeat(4, i) {']]) assert.equal(asCode(typed), made);
});

test('lists and math say things plainly', () => {
  same('[440, 550].beep(0.1)', 'beep(440, 0.1)\nbeep(550, 0.1)');
  same('sweep(200, 400, 3).beep(0.1).repeat(2)', '[200, 300, 400, 200, 300, 400].each(hz) { beep(hz, 0.1) }');
  same("['C', 'E G'].play(0.1)", "play('C E G', 0.1)");
  same('beep(300)\n[440, 550].beep()\n[300].beep()', '[300, 440, 550, 300].beep()');
  same('laser = zap()\n[440].beep()\nlaser', 'beep(440)\nzap()');
  same('repeat(2) {\n  beep()\n  [300].beep()\n}', '[440, 300, 440, 300].beep()');
  same('[200, 300].each(hz, i) { beep(hz, 0.1 + i) }', 'beep(200, 0.1)\nbeep(300, 1.1)');
  same('[200, 300].map(hz) { hz * 2 }.beep()', '[400, 600].beep()');
  same('high = [200, 300].map(hz) {\n  hz * 2 // an octave\n}\nhigh.beep()', '[400, 600].beep()');
  same('[1, 2].map(n) {\n  const hz = n * 100\n  return hz\n}\n  .beep()', '[100, 200].beep()');
  same('beep().map(level) { 128 + (level - 128) / 2 }.repeat(2)', 'beep().quieter().repeat(2)');
  same('n = 0\nforever {\n  beep()\n  n = n + 1\n  if (n === 3) break\n}', 'beep().repeat(3)');
  assert.ok(run('forever { beep() }').stream.truncated);
  assert.deepEqual(run('shape(x) = sin(x) * sin(3 * x)\ntone(shape, { hz: 110 })').stream.values, run('tone(x => sin(x) * sin(3 * x), { hz: 110 })').stream.values);
  same('low(hz) = hz / 2\nboth(a, b) = {\n  beep(a)\n  beep(b)\n}\nboth(low(800), 300)', '[400, 300].beep()');
  for (const code of ['x = a[0]\ny = [\n  [1],\n  [2]\n]', 'list.map(x => x * 2)', 'list.map(double)', 'if (beep(1) == 2) { }', 'a.each(go)', 'const forever = 1', 'foo(1)\n(2)', "'forever {'", 'x = {\n  a: 1\n}']) assert.equal(blocks(code), code);
  for (const { code } of [...SIMPLE, ...CHANGES]) assert.ok(!/=>|\bfor\b/.test(code), code);
  fails('repeat(3) {\n  break\n}', /only work inside forever/, 1);
  fails('[1, 2].bep()', 'Nothing here can do “.bep”. Did you mean .beep?', 1);
  for (const [typed, made] of [['[440, 550].beep 0.1', '[440, 550].beep(0.1)'], ['notes.beep', 'notes.beep()'], ['FOREVER', 'forever {']]) assert.equal(asCode(typed), made);
});

test('every program can be shown as JavaScript that makes the same sound', () => {
  const plays = (code: string) => { const { times, values, length } = run(code).stream; return { times, values, length }; };
  for (const [code, js] of [
    ['repeat(5, i) {\n  beep(i * 100 + 100)\n}', 'repeat(5, (i) => {\n  beep(i * 100 + 100)\n});'],
    ['laser = zap(900, 100)\nlaser\nlaser.backwards()', 'let laser = zap(900, 100)\nlaser.play()\nlaser.backwards()'],
    ['shape(x) = sin(x)\nlist = [100, 200].map(hz) { hz * 2 }\nlist.beep()', 'const shape = (x) => sin(x)\nlet list = [100, 200].map((hz) => hz * 2);\nlist.beep()'],
    ['beep\n[300].beep()', 'beep()\n;[300].beep()'], ['beep(440)', 'beep(440)'],
    ['a = [1].map(x) { max(x, 200) }.map(x) { [x, 1] }', 'let a = [1].map((x) => max(x, 200)).map((x) => [x, 1]);'],
  ]) { assert.equal(asJavaScript(code), js); assert.deepEqual(plays(js), plays(code)); }
  const programs = [...LISTINGS.map(program), ...disk.flatMap(({ sound }) => sound.recipes(sound.params).map((r) => r.code))];
  for (const code of programs) {
    const js = asJavaScript(code);
    assert.doesNotThrow(() => new Function(`"use strict"; { ${js}\n}`), code);
    assert.equal(js.split('\n').length, code.split('\n').length);
    assert.equal(asJavaScript(js), js, 'JavaScript stays as it is');
    if (!code.includes('bits')) assert.deepEqual(plays(js), plays(code), code);
  }
});

test('programs are saved by name, and make the trip through a file', () => {
  const kept = new Map<string, string>();
  let full = false;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('full'); kept.set(k, v); } } });
  assert.deepEqual(programs(), []);
  assert.ok(put('laser 10', 'zap()') && put(' "Laser  2" ', 'beep()') && put('laser 2', 'boom()'));
  assert.deepEqual(programs(), [{ name: 'LASER 2', code: 'boom()' }, { name: 'LASER 10', code: 'zap()' }]);
  assert.equal(saved('Laser 10')!.code, 'zap()');
  full = true;
  assert.equal(put('more', 'beep()'), false, 'it says so if there is no room');
  full = false;
  assert.ok(remove('LASER 2'));
  assert.equal(saved('laser 2'), undefined);
  for (const bad of ['{', '"x"', '[1, null, {"name": 3}]']) { kept.set('blip-disk', bad); assert.deepEqual(programs(), [], bad); }
  for (const name of ['LASER', 'MY LASER 2', 'V1.5 ZAP', 'ÉCLAIR']) assert.equal(nameOf(fileName(name)), name);
  assert.equal(nameOf('LASER (1).blip'), 'LASER');
  assert.equal(fileName('a/b:c'), 'A-B-C.blip');
  assert.ok(!/^\.|\//.test(fileName('../..')));
  assert.equal(tidy('x'.repeat(50)).length, 30);
});
