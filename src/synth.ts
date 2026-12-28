import { encodeWav, programAudio } from './lib/audio.ts';
import { range } from './lib/knobs.ts';
import { toLink } from './lib/link.ts';
import { createPlayer, fadeOut, RATE, sharedContext, source, takeTurn } from './lib/player.ts';
import { surface } from './lib/scope.ts';
import { fresh, HEARD, higher, LIMITS, patchFrom, patchLink, SIZE, stack, START, surprise, text, tidy, WAVES, write, type Part, type Patch } from './lib/patch.ts';
import { run } from './recipes/client.ts';

const CLOCK = 3579545 / 4, LONGEST = 61, KEPT = 'synth';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let patch: Patch = START[0][1], which = 0, name = START[0][0], language: 'blip' | 'js' = 'blip';
const now = () => patch[which];

// ---- playing

type Audio = Float32Array<ArrayBuffer>;
const player = createPlayer($('player'), { rows: true, label: 'Your sound', ready: () => made });
/** Sounds are worked out one at a time, because starting one would stop the one before. */
let line: Promise<unknown> = Promise.resolve();
function audioOf(sound: Patch): Promise<Audio | undefined> {
  const work = line.then(async () => {
    const reply = await run({ code: text(write(sound)), clock: CLOCK, maxCycles: LONGEST * CLOCK });
    return reply && reply.error === undefined ? programAudio(reply.result, CLOCK, RATE) : undefined;
  });
  line = work.catch(() => undefined);
  return work;
}
let version = 0, soon = 0, made: Promise<boolean> = Promise.resolve(false);
/** Work out the sound again. The very sound on show is made by the code on show. */
function remake() {
  const mine = ++version;
  notes.clear();
  made = audioOf(patch).then((audio) => { if (mine !== version) return made; if (!audio) return false; player.load(audio, { name, caption: '' }); return true; });
  return made;
}
const later = () => { clearTimeout(soon); soon = window.setTimeout(() => { if (!player.playing) void remake(); }, 80); };
async function hear() { clearTimeout(soon); player.stop(); const mine = version + 1; if (await remake() && mine === version) player.play(); }

// ---- the keyboard

const notes = new Map<number, Promise<Audio | undefined>>();
const KEYS = 'awsedftgyhujk', BLACK = [1, 3, 6, 8, 10], NOTES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B', 'high C'];
let pressed = 0;
async function strike(n: number) {
  const mine = ++pressed, context = sharedContext(), key = $('keys').children[n];
  let audio = notes.get(n);
  if (!audio) notes.set(n, audio = audioOf(higher(patch, n)));
  const heard = await audio;
  if (!heard || mine !== pressed) return;
  const playing = source(context, heard);
  let over = false;
  const end = () => { if (over) return; over = true; fadeOut(playing); key.classList.remove('on'); };
  takeTurn(end);
  playing.node.onended = end;
  playing.node.start();
  key.classList.add('on');
}
NOTES.forEach((note, n) => {
  const key = document.createElement('button');
  key.className = BLACK.includes(n) ? 'black' : '';
  key.setAttribute('aria-label', n ? `${note}, ${n} half step${n > 1 ? 's' : ''} higher` : `${note}, just as it is`);
  key.innerHTML = `<kbd>${KEYS[n]}</kbd>`;
  key.onpointerdown = (e) => { if (e.button) return; key.releasePointerCapture(e.pointerId); void strike(n); };
  key.onpointerenter = (e) => { if (e.buttons & 1 && e.pointerType !== 'touch') void strike(n); };
  // Enter and Space press a key too, and those clicks come with no pointer
  key.onclick = (e) => { if (!e.detail) void strike(n); };
  $('keys').append(key);
});
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest('input:not([type=range]),select,textarea')) return;
  const n = KEYS.indexOf(e.key.toLowerCase());
  if (n >= 0 && e.key.length === 1) void strike(n);
});

// ---- the code

let shown = new Map<string, string>();
function showCode(light: boolean) {
  const lines = write(patch, language), code = $('code');
  let first: HTMLElement | undefined;
  code.replaceChildren(...lines.map(({ id, text }) => {
    const row = document.createElement('span'), remark = text.match(/^(.*?)(\/\/ .*)$/);
    row.append(remark ? remark[1] : text);
    if (remark) row.append(Object.assign(document.createElement('i'), { textContent: remark[2] }));
    row.append('\n');
    if (light && shown.get(id) !== text.trim() && text.trim() !== '}') { row.className = 'lit'; first ??= row; }
    return row;
  }));
  shown = new Map(lines.map((l) => [l.id, l.text.trim()]));
  // Keep the line that moved in view, without moving the page
  if (first && (first.offsetTop < code.scrollTop || first.offsetTop + 60 > code.scrollTop + code.clientHeight)) code.scrollTop = first.offsetTop - code.clientHeight / 3;
  for (const b of document.querySelectorAll<HTMLElement>('#languages button')) b.ariaPressed = String(b.dataset.as === language);
  $('about').textContent = language === 'blip' ? 'This is the code you’re hearing. BLIP-64 is the museum’s own small language.' : 'The same sound for your own web page or game. There’s nothing to install.';
}

// ---- the controls

const refresh: (() => void)[] = [];
/** Change the sound. `done` is false while a slider is still moving. */
function change(changes: Partial<Part>, done = true) {
  patch = patch.map((p, i) => (i === which ? { ...p, ...changes } : p));
  name = 'Your sound';
  changed(done);
}
function changed(done: boolean) {
  for (const f of refresh) f();
  showCode(true);
  keep();
  if (done) void hear(); else later();
}
let linked = 0;
function keep() {
  try { localStorage.setItem(KEPT, JSON.stringify({ patch, name })); } catch { /* private windows may refuse */ }
  const mine = ++linked;
  void toLink(`// ${name === 'Your sound' ? 'From the synth' : name}\n${text(write(patch))}`).then((hash) => { if (mine === linked) $<HTMLAnchorElement>('to-blip').href = `../blip/${hash}`; });
}

function card(id: keyof typeof HEARD, title: string, words: string) {
  const el = document.createElement('section'), [game, sound, address] = HEARD[id];
  el.className = `panel card-${id}`;
  el.innerHTML = '<h2></h2><p></p><div class="body"></div><p class="hint">Listen for it in <a></a></p>';
  el.querySelector('h2')!.textContent = title;
  el.querySelector('p')!.textContent = words;
  Object.assign(el.querySelector('a')!, { href: `../${address}`, textContent: `${game}: ${sound}` });
  $('cards').append(el);
  return el.querySelector<HTMLElement>('.body')!;
}
function choices<T>(host: HTMLElement, label: string, all: [text: string, value: T][], on: (v: T) => boolean, pick: (v: T) => void) {
  const row = document.createElement('div');
  row.className = 'choices';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', label);
  const buttons = all.map(([text, value]) => { const b = document.createElement('button'); b.textContent = text; b.onclick = () => pick(value); return b; });
  row.append(...buttons);
  host.append(row);
  refresh.push(() => buttons.forEach((b, i) => { b.ariaPressed = String(on(all[i][1])); }));
  return buttons;
}
function slider(host: HTMLElement, label: string, [min, max]: readonly [number, number], step: number, get: (p: Part) => number, set: (v: number) => Partial<Part>, say: (p: Part) => string) {
  const knob = range(label);
  Object.assign(knob.input, { min: String(min), max: String(max), step: String(step) });
  knob.input.oninput = () => change(set(knob.input.valueAsNumber), false);
  knob.input.onchange = () => void hear();
  host.append(knob.div);
  refresh.push(() => { knob.put(get(now()), say(now())); knob.input.setAttribute('aria-valuetext', say(now())); });
  return knob;
}
const several = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// 1. The wave
{
  const body = card('wave', 'Pick a wave', 'One tiny wave, played over and over. Its shape makes the tone. Draw your own on the bars!');
  const shapes = choices(body, 'Wave', [...WAVES.map(([n], i): [string, number] => [n, i]), ['coin flips', -1]], (i) => (i < 0 ? now().noise : !now().noise && WAVES[i][1].every((v, k) => v === now().wave[k])),
    (i) => change(i < 0 ? { noise: true } : { noise: false, wave: WAVES[i][1], bricks: 0 }));
  shapes.forEach((b, i) => { const wave = WAVES[i]?.[1] ?? Array.from({ length: SIZE }, (_, k) => ((k * k * 7 + k * 3) % 11 < 5 ? 0 : 255)); b.insertAdjacentHTML('afterbegin', `<svg viewBox="-1 -1 66 34" aria-hidden="true"><path d="M${wave.map((v, k) => `${k * 2} ${32 - v / 8}h2`).join('L')}"/></svg>`); });
  body.lastElementChild!.classList.add('waves');
  const bars = document.createElement('canvas');
  bars.id = 'bars';
  bars.tabIndex = 0;
  bars.setAttribute('role', 'application');
  body.append(bars);
  let at = 0, last: [number, number] | undefined, focused = false;
  const draw = () => {
    const { g, w, h } = surface(bars), wide = w / SIZE;
    bars.classList.toggle('off', now().noise);
    now().wave.forEach((v, i) => { const y = h - 4 - (v / 255) * (h - 8), middle = h / 2; g.fillStyle = focused && i === at ? '#fff' : '#78dc00'; g.fillRect(i * wide + 1, Math.min(y, middle), wide - 2, Math.max(2, Math.abs(y - middle))); });
    bars.setAttribute('aria-label', `The wave, as 32 bars. Bar ${at + 1} is ${now().wave[at]}. Left and right pick a bar, and up and down move it.`);
  };
  refresh.push(draw);
  new ResizeObserver(draw).observe(bars);
  const point = (e: PointerEvent): [number, number] => { const box = bars.getBoundingClientRect(); return [Math.max(0, Math.min(SIZE - 1, Math.floor(((e.clientX - box.left) / box.width) * SIZE))), Math.max(0, Math.min(255, Math.round(255 * (1 - (e.clientY - box.top - 4) / (box.height - 8)))))]; };
  const put = (e: PointerEvent) => {
    const [i, v] = point(e), [i0, v0] = last ?? [i, v], wave = [...now().wave];
    // Fill in the bars that a quick stroke jumps over
    for (let k = Math.min(i, i0); k <= Math.max(i, i0); k++) wave[k] = Math.round(i === i0 ? v : v0 + ((v - v0) * (k - i0)) / (i - i0));
    last = [i, v];
    change({ wave, noise: false, bricks: 0 }, false);
  };
  bars.onpointerdown = (e) => { bars.setPointerCapture(e.pointerId); last = undefined; put(e); };
  bars.onpointermove = (e) => { if (last) put(e); };
  bars.onpointerup = bars.onpointercancel = () => { if (last) { last = undefined; void hear(); } };
  bars.onfocus = () => { focused = bars.matches(':focus-visible'); draw(); };
  bars.onblur = () => { focused = false; draw(); };
  bars.onkeydown = (e) => {
    const along = { ArrowLeft: -1, ArrowRight: 1 }[e.key], up = { ArrowUp: 16, ArrowDown: -16 }[e.key];
    if (!along && !up) return;
    e.preventDefault();
    focused = true;
    if (along) { at = (at + along + SIZE) % SIZE; draw(); return; }
    const wave = [...now().wave];
    wave[at] = Math.max(0, Math.min(255, wave[at] + up!));
    change({ wave, noise: false, bricks: 0 }, !e.repeat);
  };
  body.insertAdjacentHTML('beforeend', '<h3>Or stack up bricks</h3>');
  choices(body, 'Blocky waves to stack', [['1 wave', 1], ['2 waves', 2], ['4 waves', 4], ['8 waves', 8]], (b) => !now().noise && !!(now().bricks & b), (b) => {
    const bricks = (now().noise ? 0 : now().bricks) ^ b;
    change({ noise: false, bricks, wave: stack(bricks || 1), ...(bricks ? {} : { bricks: 1 }) });
  });
}
// 2. Its pitch. Each octave takes the same length of slider, as it does to the ear
{
  const body = card('pitch', 'Move the pitch', 'Read the wave faster and the note goes up. Start in one place and end in another.');
  const [low, high] = LIMITS.hz, place = (hz: number) => (1000 * Math.log(hz / low)) / Math.log(high / low), hz = (v: number) => Math.round(low * (high / low) ** (v / 1000));
  const says = (v: number) => (now().noise ? `${(v * SIZE).toLocaleString('en-US')} flips a second` : `${v.toLocaleString('en-US')} waves a second`);
  slider(body, 'Start', [0, 1000], 1, (p) => place(p.from), (v) => ({ from: hz(v) }), (p) => says(p.from));
  slider(body, 'End', [0, 1000], 1, (p) => place(p.to), (v) => ({ to: hz(v) }), (p) => says(p.to));
  choices(body, 'How it gets there', [['Slide', 'slide'], ['There and back', 'back'], ['Jump between', 'jump']] as [string, Part['move']][], (m) => now().move === m, (move) => change({ move }));
  slider(body, 'How long', LIMITS.seconds, 0.01, (p) => p.seconds, (seconds) => ({ seconds }), (p) => `${p.seconds} seconds`);
}
// 3. Starting again
{
  const body = card('again', 'Start it again', 'Play it again before you’ve had time to blink. A short blip turns into something new.');
  slider(body, 'Times', LIMITS.times, 1, (p) => p.times, (times) => ({ times }), (p) => (p.times === 1 ? 'Just once' : `${p.times} times`));
  const climb = slider(body, 'Each time', LIMITS.step, 1, (p) => p.step, (step) => ({ step }), (p) => (p.step ? `${several(Math.abs(p.step), 'half step')} ${p.step > 0 ? 'higher' : 'lower'}` : 'The same note'));
  const [echo] = choices(body, 'Echo', [['Each one quieter', true]], () => now().echo, () => change({ echo: !now().echo }));
  refresh.push(() => { climb.input.disabled = echo.disabled = now().times === 1; });
}
// 4. How loud
{
  const body = card('loud', 'Shape the loudness', 'Make the wave smaller as it goes, and the sound dies away like an explosion.');
  choices(body, 'Loudness', [['Fade out', 'out'], ['Stay loud', 'none'], ['Fade in', 'in']] as [string, Part['loud']][], (l) => now().loud === l, (loud) => change({ loud }));
}
// 5. Breaking it
{
  const body = card('break', 'Break it', 'Shave slivers off every number until they roll over from 0 to 255. Or squeeze them into fewer levels.');
  slider(body, 'Slivers shaved off', LIMITS.slivers, 1, (p) => p.slivers, (n) => ({ slivers: n }), (p) => (p.slivers ? String(p.slivers) : 'None'));
  const bits = slider(body, 'Levels', LIMITS.bits, 1, (p) => p.bits, (n) => ({ bits: n }), (p) => String(2 ** p.bits));
  // A coin only has two sides, so there is nothing to squeeze
  refresh.push(() => { bits.input.disabled = now().noise; });
}

// ---- one sound or two, and where to start

function parts() {
  // Alone, there is nothing to choose between
  $('parts').replaceChildren(...(patch.length > 1 ? patch : []).map((_, i) => {
    const b = document.createElement('button');
    b.textContent = `Sound ${i + 1}`;
    b.ariaPressed = String(i === which);
    b.onclick = () => { which = i; for (const f of refresh) f(); };
    return b;
  }), Object.assign(document.createElement('button'), patch.length > 1
    ? { textContent: `Take away sound ${which + 1}`, className: 'plain', onclick: () => { patch = patch.filter((_, i) => i !== which); which = 0; name = 'Your sound'; changed(true); } }
    : { textContent: 'Join another sound', className: 'plain', onclick: () => { patch = [...patch, fresh()]; which = 1; name = 'Your sound'; changed(true); } }));
}
refresh.push(parts);

function begin(called: string, next: Patch, aloud: boolean) {
  patch = next;
  which = 0;
  name = called;
  player.reset();
  for (const f of refresh) f();
  showCode(false);
  keep();
  if (aloud) void hear(); else void remake();
}
for (const [called, next] of [...START, ['Surprise me', undefined]] as [string, Patch | undefined][]) {
  const b = document.createElement('button');
  b.textContent = called;
  if (!next) b.className = 'surprise';
  b.onclick = () => begin(next ? called : 'Your sound', next ?? surprise(), true);
  if (next) refresh.push(() => { b.ariaPressed = String(name === called); });
  $('starts').append(b);
}

// ---- taking it away

const say = (words: string) => { $('said').textContent = words; };
async function copy(what: string, done: string) { try { await navigator.clipboard.writeText(what); say(done); } catch { say('This browser wouldn’t copy it. You can select it and copy it yourself.'); } }
for (const b of document.querySelectorAll<HTMLElement>('#languages button')) b.onclick = () => { language = b.dataset.as as typeof language; showCode(false); say(''); };
$('copy').onclick = () => void copy(text(write(patch, language)), language === 'js' ? 'Copied. Call play() when someone clicks.' : 'Copied. Paste it into BLIP-64 to run it.');
$('share').onclick = () => { const url = location.origin + location.pathname + patchLink(patch); void copy(url, 'Link copied. The whole sound is in it.'); };
$('download').onclick = async () => {
  const audio = await audioOf(patch);
  if (!audio) return;
  const url = URL.createObjectURL(new Blob([encodeWav(audio, RATE)], { type: 'audio/wav' })), a = document.createElement('a');
  a.href = url;
  a.download = `${name.toLowerCase().replaceAll(' ', '-')}.wav`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// ---- opening

let opened: { patch: Patch; name: string } | undefined;
const linkedSound = patchFrom(location.hash);
if (linkedSound) opened = { patch: linkedSound, name: 'Your sound' };
else try { const old = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as { patch: unknown; name: unknown } | null, sound = tidy(old?.patch); if (sound) opened = { patch: sound, name: START.some(([n]) => n === old!.name) ? String(old!.name) : 'Your sound' }; } catch { /* start afresh */ }
if (location.hash) history.replaceState(null, '', location.pathname);
begin(opened?.name ?? START[0][0], opened?.patch ?? START[0][1], false);
