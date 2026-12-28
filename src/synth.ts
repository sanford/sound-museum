import { encodeWav, programAudio } from './lib/audio.ts';
import { dial } from './lib/dial.ts';
import { toLink } from './lib/link.ts';
import { fadeOut, hush, RATE, sharedContext, source, takeTurn } from './lib/player.ts';
import { drawRows, planRows, STRIP, type Plan } from './lib/rows.ts';
import { measurePeaks, surface, type Peaks } from './lib/scope.ts';
import { higher, patchFrom, patchLink, PLAIN, sides, SIZE, START, surprise, text, tidy, WAVES, write, type Knob, type Patch } from './lib/patch.ts';
import { run } from './recipes/client.ts';

const CLOCK = 3579545 / 4, LONGEST = 61, KEPT = 'synth', MINE = 'Your sound';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const still = matchMedia('(prefers-reduced-motion: reduce)');

let patch: Patch = START[0][1], name = START[0][0], language: 'blip' | 'js' = 'blip';

// ---- the sound

type Audio = Float32Array<ArrayBuffer>;
/** Sounds are worked out one at a time, because starting one would stop the one before. */
let line: Promise<unknown> = Promise.resolve();
/** Every note of the sound as it is now, once it has been worked out. 0 is the sound itself. */
let notes = new Map<number, Promise<Audio | undefined>>();
function audioOf(n: number): Promise<Audio | undefined> {
  let audio = notes.get(n);
  if (audio) return audio;
  const mine = notes, code = text(write(higher(patch, n)));
  audio = line.then(async () => {
    // A knob has moved on since
    if (mine !== notes) return undefined;
    const reply = await run({ code, clock: CLOCK, maxCycles: LONGEST * CLOCK });
    return reply && reply.error === undefined ? programAudio(reply.result, CLOCK, RATE) : undefined;
  });
  line = audio.catch(() => undefined);
  notes.set(n, audio);
  return audio;
}

let playing: { context: BaseAudioContext; from: number; long: number } | undefined, pressed = 0;
async function strike(n: number) {
  const mine = ++pressed, context = sharedContext(), key = keys.get(n), audio = await audioOf(n);
  if (!audio || mine !== pressed) return;
  const sound = source(context, audio);
  let over = false;
  const end = () => { if (over) return; over = true; fadeOut(sound); key?.classList.remove('on'); playing = undefined; draw(); };
  takeTurn(end);
  sound.node.onended = end;
  sound.node.start();
  key?.classList.add('on');
  playing = { context, from: context.currentTime, long: audio.length };
  look(audio);
  requestAnimationFrame(frame);
}

// ---- the screen

const show = $<HTMLCanvasElement>('show');
let seen: { audio: Audio; plan: Plan; peaks: Peaks } | undefined, frames = 0;
function look(audio: Audio) { if (seen?.audio !== audio) seen = { audio, plan: planRows(audio, RATE), peaks: measurePeaks(audio, show.clientWidth) }; draw(); }
function draw() {
  $('play').classList.toggle('on', !!playing);
  $('play').ariaLabel = playing ? 'Stop' : 'Play';
  $('play').querySelector('path')!.setAttribute('d', playing ? 'M6 6h12v12H6z' : 'M7 4v16l13-8z');
  if (!seen || !show.clientWidth || show.clientHeight < STRIP + 30) return;
  const at = playing ? Math.min(playing.long, (playing.context.currentTime - playing.from) * RATE) : 0;
  drawRows(show, seen.audio, seen.plan, seen.peaks, at, !playing, !still.matches);
}
function frame(t: number) { if (!playing || t === frames) return; frames = t; draw(); requestAnimationFrame(frame); }
new ResizeObserver(() => { if (seen) seen.peaks = measurePeaks(seen.audio, show.clientWidth); draw(); }).observe(show);
show.onclick = () => $('play').click();

// ---- changing it

let soon = 0, linked = 0;
const refresh: (() => void)[] = [];
/** Show the sound as it is now. `aloud` plays it too. */
async function settle(aloud: boolean) {
  clearTimeout(soon);
  notes = new Map();
  if (aloud) return strike(0);
  const mine = notes, audio = await audioOf(0);
  if (audio && mine === notes && !playing) look(audio);
}
/** `done` is false while a knob is still turning. */
function change(changes: Partial<Patch>, done: boolean, what: string) {
  const before = JSON.stringify(patch);
  patch = { ...patch, ...changes };
  const moved = JSON.stringify(patch) !== before;
  name = MINE;
  for (const f of refresh) f();
  $('what').textContent = what;
  // Letting go of a knob changes nothing, so its line stays lit
  if (moved) showCode(true, Object.keys(changes)[0]);
  if (done) { keep(); void settle(true); return; }
  clearTimeout(soon);
  soon = window.setTimeout(() => void settle(false), 50);
}
function begin(called: string, next: Patch, aloud: boolean) {
  hush();
  patch = next;
  name = called;
  for (const f of refresh) f();
  $('what').textContent = '';
  $('line').textContent = '';
  showCode(false);
  keep();
  void settle(aloud);
}
function keep() {
  try { localStorage.setItem(KEPT, JSON.stringify({ patch, name })); } catch { /* private windows may refuse */ }
  const mine = ++linked;
  void toLink(`// ${name === MINE ? 'From the synth' : name}\n${text(write(patch))}`).then((hash) => { if (mine === linked) $<HTMLAnchorElement>('to-blip').href = `../blip/${hash}`; });
}

// ---- the code

let shown = new Map<string, string>();
/** The line that a knob is all about, where turning it moves others too. */
const OWN: Record<string, string> = { level1: 'level1', level2: 'level2', noise: 'noise', echo: 'echo', delay: 'back', wave1: 'wave1', wave2: 'wave2', move: 'move' };
function showCode(light: boolean, by = '') {
  const lines = write(patch, language), lit: string[] = [];
  $('code').replaceChildren(...lines.map(({ id, text }) => {
    const row = document.createElement('span'), remark = text.match(/^(.*?)(\/\/ .*)$/);
    row.append(remark ? remark[1] : text);
    if (remark) row.append(Object.assign(document.createElement('i'), { textContent: remark[2] }));
    row.append('\n');
    if (light && text.trim() && text.trim() !== '}' && shown.get(id) !== text.trim()) { row.className = 'lit'; lit.push(text.trim()); }
    return row;
  }));
  shown = new Map(lines.map((l) => [l.id, l.text.trim()]));
  // The screen has room for one line. A knob at zero may have none
  if (light) $('line').textContent = (OWN[by] ? lines.find((l) => l.id === OWN[by])?.text.trim() : lit.find((l) => !/^(const along|let |\/\/)/.test(l)) ?? lit[0]) ?? '';
  for (const b of document.querySelectorAll<HTMLElement>('#languages button')) b.ariaPressed = String(b.dataset.as === language);
  $('about').textContent = language === 'blip' ? 'This is the code you’re hearing. BLIP-64 is the museum’s own small language.' : 'The same sound for your own web page or game. There’s nothing to install.';
}

// ---- the racks

function module(rack: string, title: string, wide = false) {
  const el = document.createElement('div');
  el.className = `module${wide ? ' wide' : ''}`;
  el.innerHTML = '<h3></h3><div class="face"></div>';
  el.querySelector('h3')!.textContent = title;
  $(rack).append(el);
  return el.querySelector<HTMLElement>('.face')!;
}
function knob(face: HTMLElement, k: Knob, label: string, say: (v: number) => string, long: (v: number) => string = say, even = false) {
  const title = face.parentElement!.querySelector('h3')!.textContent!, whole = title === label ? title : `${title} ${label.toLowerCase()}`;
  const d = dial(k, { label, name: whole, say, even, rest: PLAIN[k], turned: (v, done) => change({ [k]: v }, done, `${whole}: ${long(v)}`) });
  face.append(d.el);
  refresh.push(() => d.put(patch[k]));
}
/** A small picture of what a module does. */
function sketch(face: HTMLElement, at: (x: number) => number) {
  face.insertAdjacentHTML('beforeend', '<svg class="sketch" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke"/></svg>');
  const path = face.lastElementChild!.querySelector('path')!;
  refresh.push(() => path.setAttribute('d', `M${Array.from({ length: 101 }, (_, x) => `${x} ${(28 - 26 * Math.max(0, Math.min(1, at(x / 100)))).toFixed(1)}`).join('L')}`));
}
const percent = (v: number) => `${Math.round(v * 100)}%`, big = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));
const waves = (v: number) => `${v.toLocaleString('en-US')} waves a second`, steps = (v: number) => (v ? `${v > 0 ? '+' : ''}${v}` : '0');

for (const n of [1, 2] as const) {
  const key = `wave${n}` as const, level = `level${n}` as const, face = module('generators', `Wave ${n}`);
  const bars = document.createElement('canvas'), row = document.createElement('div');
  bars.className = 'bars';
  bars.tabIndex = 0;
  bars.setAttribute('role', 'application');
  row.className = 'pick';
  row.innerHTML = '<button>‹</button><span></span><button>›</button>';
  face.append(bars, row);
  let at = 0, last: [number, number] | undefined, focused = false;
  const which = () => WAVES.findIndex(([, w]) => w.every((v, i) => v === patch[key][i]));
  const set = (wave: number[], done: boolean, what: string) => change({ [key]: wave, ...(patch[level] ? {} : { [level]: 0.8 }) }, done, `Wave ${n}: ${what}`);
  [...row.querySelectorAll('button')].forEach((b, i) => {
    b.ariaLabel = `${i ? 'Next' : 'Last'} shape for wave ${n}`;
    b.onclick = () => { const w = which(), next = w < 0 ? 0 : (w + (i ? 1 : WAVES.length - 1)) % WAVES.length; set(WAVES[next][1], true, WAVES[next][0]); };
  });
  const paint = () => {
    const { g, w, h } = surface(bars), wide = w / SIZE, middle = h / 2;
    bars.classList.toggle('off', !patch[level]);
    patch[key].forEach((v, i) => { const y = h - 3 - (v / 255) * (h - 6); g.fillStyle = focused && i === at ? '#fff' : '#78dc00'; g.fillRect(i * wide + 0.5, Math.min(y, middle), wide - 1, Math.max(2, Math.abs(y - middle))); });
    bars.setAttribute('aria-label', `Wave ${n}, as 32 bars. Bar ${at + 1} is ${patch[key][at]}. Left and right pick a bar, and up and down move it.`);
    row.querySelector('span')!.textContent = WAVES[which()]?.[0] ?? 'your own';
  };
  refresh.push(paint);
  new ResizeObserver(paint).observe(bars);
  const put = (e: PointerEvent) => {
    const box = bars.getBoundingClientRect(), i = Math.max(0, Math.min(SIZE - 1, Math.floor(((e.clientX - box.left) / box.width) * SIZE))), v = Math.max(0, Math.min(255, Math.round(255 * (1 - (e.clientY - box.top - 3) / (box.height - 6)))));
    const [i0, v0] = last ?? [i, v], wave = [...patch[key]];
    // Fill in the bars that a quick stroke jumps over
    for (let k = Math.min(i, i0); k <= Math.max(i, i0); k++) wave[k] = Math.round(i === i0 ? v : v0 + ((v - v0) * (k - i0)) / (i - i0));
    last = [i, v];
    set(wave, false, 'your own');
  };
  bars.onpointerdown = (e) => { bars.setPointerCapture(e.pointerId); last = undefined; put(e); };
  bars.onpointermove = (e) => { if (last) put(e); };
  bars.onpointerup = bars.onpointercancel = () => { if (last) { last = undefined; set(patch[key], true, WAVES[which()]?.[0] ?? 'your own'); } };
  bars.onfocus = () => { focused = bars.matches(':focus-visible'); paint(); };
  bars.onblur = () => { focused = false; paint(); };
  bars.onkeydown = (e) => {
    const along = { ArrowLeft: -1, ArrowRight: 1 }[e.key], up = { ArrowUp: 16, ArrowDown: -16 }[e.key];
    if (!along && !up) return;
    e.preventDefault();
    focused = true;
    if (along) { at = (at + along + SIZE) % SIZE; paint(); return; }
    const wave = [...patch[key]];
    wave[at] = Math.max(0, Math.min(255, wave[at] + up!));
    set(wave, true, `bar ${at + 1} is ${wave[at]}`);
  };
  knob(face, level, 'Level', percent);
  if (n === 2) knob(face, 'tune', 'Tune', steps, (v) => `${steps(v)} half steps`);
}
knob(module('generators', 'Noise'), 'noise', 'Level', percent);

{
  const face = module('shapers', 'Pitch', true), high = (hz: number) => Math.log(hz / 20) / Math.log(200);
  const way = (x: number) => ({ slide: x, back: 1 - Math.abs(1 - 2 * x), jump: Math.floor(x * 8) % 2, hop: x < 0.2 ? 0 : 1 })[patch.move];
  sketch(face, (x) => high(patch.from) + (high(patch.to) - high(patch.from)) * way(x));
  knob(face, 'from', 'Start', big, waves, true);
  knob(face, 'to', 'End', big, waves, true);
  knob(face, 'seconds', 'Length', (v) => `${v}s`, (v) => `${v} seconds`, true);
  const row = document.createElement('div');
  row.className = 'moves';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'How the pitch moves');
  for (const [move, label, path] of [['slide', 'Slide', 'M2 14L22 4'], ['back', 'There and back', 'M2 14L12 4L22 14'], ['jump', 'Jump between', 'M2 14H7V4H12V14H17V4H22'], ['hop', 'Hop up once', 'M2 14H8V4H22']] as const) {
    const b = document.createElement('button');
    b.ariaLabel = b.title = label;
    b.innerHTML = `<svg viewBox="0 0 24 18" aria-hidden="true"><path d="${path}"/></svg>`;
    b.onclick = () => change({ move }, true, label);
    refresh.push(() => { b.ariaPressed = String(patch.move === move); });
    row.append(b);
  }
  face.append(row);
}
knob(module('shapers', 'Break'), 'slivers', 'Slivers', String, (v) => `${v} shaved off by the end`);
{
  const face = module('shapers', 'Filter'), high = (hz: number) => Math.log(hz / 60) / Math.log(16000 / 60), open = (v: number) => (v >= 16000 ? 'open' : big(v));
  sketch(face, (x) => high(patch.bright) + (high(patch.dim) - high(patch.bright)) * x);
  knob(face, 'bright', 'Start', open, (v) => (v >= 16000 ? 'wide open' : `softens above ${waves(v)}`), true);
  knob(face, 'dim', 'End', open, (v) => (v >= 16000 ? 'wide open' : `softens above ${waves(v)}`), true);
}
{
  const face = module('shapers', 'Loudness');
  sketch(face, (x) => (patch.fadeIn ? Math.min(1, x / patch.fadeIn) : 1) * (patch.fadeOut ? Math.min(1, (1 - x) / patch.fadeOut) : 1));
  knob(face, 'fadeIn', 'Fade in', percent, (v) => `${percent(v)} of the sound`);
  knob(face, 'fadeOut', 'Fade out', percent, (v) => `${percent(v)} of the sound`);
}
knob(module('effects', 'Crush'), 'crush', 'Crush', (v) => (v ? String(v) : 'off'), (v) => (v ? `${sides(v) * 2 + 1} levels` : 'off'));
{
  const face = module('effects', 'Repeat');
  knob(face, 'times', 'Times', String);
  knob(face, 'step', 'Climb', steps, (v) => `${steps(v)} half steps each time`);
}
{
  const face = module('effects', 'Echo');
  knob(face, 'echo', 'Amount', percent);
  knob(face, 'delay', 'Delay', (v) => `${v}s`, (v) => `${v} seconds`);
}

// ---- the keyboard: an octave down, and an octave up. The letters start on the sound just as it is

const keys = new Map<number, HTMLElement>(), LETTERS = 'awsedftgyhujk', NOTES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
for (let n = -12; n <= 12; n++) {
  const key = document.createElement('button'), note = NOTES[(n + 12) % 12];
  key.className = `${note.includes('sharp') ? 'black' : ''}${n < 0 ? ' low' : ''}`;
  key.setAttribute('aria-label', n ? `${note}, ${Math.abs(n)} half step${Math.abs(n) > 1 ? 's' : ''} ${n > 0 ? 'higher' : 'lower'}` : `${note}, just as it is`);
  if (LETTERS[n]) key.innerHTML = `<kbd>${LETTERS[n]}</kbd>`;
  key.onpointerdown = (e) => { if (e.button) return; if (key.hasPointerCapture(e.pointerId)) key.releasePointerCapture(e.pointerId); void strike(n); };
  key.onpointerenter = (e) => { if (e.buttons & 1 && e.pointerType === 'mouse') void strike(n); };
  // Enter and Space press a key too, and those clicks come with no pointer
  key.onclick = (e) => { if (!e.detail) void strike(n); };
  keys.set(n, key);
  $('keys').append(key);
}
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest('select,textarea,input')) return;
  const n = e.key.length === 1 ? LETTERS.indexOf(e.key.toLowerCase()) : -1;
  if (n >= 0) void strike(n);
  else if (e.key === ' ' && !(e.target as Element).closest('button,a,pre')) { e.preventDefault(); $('play').click(); }
});

// ---- along the top

$('play').onclick = () => { if (playing) { pressed++; hush(); } else void strike(0); };
const starts = $<HTMLSelectElement>('starts');
starts.append(new Option(MINE), ...START.map(([n]) => new Option(n)));
refresh.push(() => { starts.value = name; starts.options[0].hidden = name !== MINE; });
const pickStart = (i: number) => begin(START[i][0], START[i][1], true), here = () => START.findIndex(([n]) => n === name);
starts.onchange = () => { if (starts.selectedIndex) pickStart(starts.selectedIndex - 1); };
$('before').onclick = () => pickStart(((here() < 0 ? 0 : here()) + START.length - 1) % START.length);
$('after').onclick = () => pickStart((here() + 1) % START.length);
$('surprise').onclick = () => begin(MINE, surprise(), true);

/** Say on the button itself that it worked. */
async function copy(button: HTMLElement, what: string) {
  const words = button.dataset.words ??= button.textContent!;
  let done = 'Copied';
  try { await navigator.clipboard.writeText(what); } catch { done = 'Couldn’t copy'; }
  button.textContent = done;
  setTimeout(() => { button.textContent = words; }, 1500);
}
$('share').onclick = () => void copy($('share'), location.origin + location.pathname + patchLink(patch));
$('copy').onclick = () => void copy($('copy'), text(write(patch, language)));
$('download').onclick = async () => {
  const audio = await audioOf(0);
  if (!audio) return;
  const url = URL.createObjectURL(new Blob([encodeWav(audio, RATE)], { type: 'audio/wav' })), a = document.createElement('a');
  a.href = url;
  a.download = `${name.toLowerCase().replaceAll(' ', '-')}.wav`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
for (const b of document.querySelectorAll<HTMLElement>('#languages button')) b.onclick = () => { language = b.dataset.as as typeof language; showCode(false); };

// ---- opening

let first: { patch: Patch; name: string } = { patch: START[0][1], name: START[0][0] };
const sent = patchFrom(location.hash);
if (sent) first = { patch: sent, name: MINE };
else try { const old = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as { patch: unknown; name: unknown } | null, sound = tidy(old?.patch); if (sound) first = { patch: sound, name: START.some(([n]) => n === old!.name) ? String(old!.name) : MINE }; } catch { /* start afresh */ }
if (location.hash.startsWith('#s=')) history.replaceState(null, '', location.pathname);
begin(first.name, first.patch, false);
