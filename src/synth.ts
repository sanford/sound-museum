import { encodeWav, programAudio } from './lib/audio.ts';
import { lessons } from './how.ts';
import { dial } from './lib/dial.ts';
import { toLink } from './lib/link.ts';
import { fadeOut, hush, RATE, sharedContext, source, takeTurn, VOLUME } from './lib/player.ts';
import { drawRows, planRows, STRIP, type Plan } from './lib/rows.ts';
import { measurePeaks, surface, type Peaks } from './lib/scope.ts';
import { FILTERS, higher, lasts, loudness, OSC, patchFrom, patchLink, PLAIN, sides, SIZE, START, surprise, text, through, tidy, TYPES, WAVES, write, type MainKnob, type Oscillator, type OscKnob, type Patch } from './lib/patch.ts';
import { run } from './recipes/client.ts';

const CLOCK = 3579545 / 4, LONGEST = 61, KEPT = 'synth', MINE = 'Your sound';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const still = matchMedia('(prefers-reduced-motion: reduce)');

let patch: Patch = START[0][1], name = START[0][0], language: 'blip' | 'js' = 'blip';

// ---- the sound

type Audio = Float32Array<ArrayBuffer>;
/** Sounds are worked out one at a time, because starting one would stop the one before. */
let line: Promise<unknown> = Promise.resolve();
function render(p: Patch, wanted: () => boolean): Promise<Audio | undefined> {
  const audio = line.then(async () => {
    // Something newer has taken its place
    if (!wanted()) return undefined;
    const reply = await run({ code: text(write(p)), clock: CLOCK, maxCycles: LONGEST * CLOCK });
    return reply && reply.error === undefined ? programAudio(reply.result, CLOCK, RATE) : undefined;
  });
  line = audio.catch(() => undefined);
  return audio;
}
/** Every note of the sound as it is now, once it has been worked out. 0 is the sound itself. */
let notes = new Map<string, Promise<Audio | undefined>>();
/** The longest that holding down a key can hold a note, in seconds. */
const HELD = 3;
const noteOf = (n: number, held: boolean): Patch => ({ ...higher(patch, n), ...(held ? { hold: HELD } : {}) });
function audioOf(n: number, held = false) {
  const mine = notes, id = `${n} ${held}`;
  let audio = mine.get(id);
  if (!audio) mine.set(id, audio = render(noteOf(n, held), () => mine === notes));
  return audio;
}

interface Playing { sound: ReturnType<typeof source>; context: AudioContext; from: number; long: number; end: () => void; letting?: boolean }
let playing: Playing | undefined, pressed = 0;
/** The key that is down now. */
let finger: { n: number } | undefined;
/** Play a note. `held` lets it last for as long as the key is down. A sound that repeats plays itself. */
async function strike(n: number, held = false) {
  const mine = ++pressed, context = sharedContext(), key = keys.get(n), holds = held && patch.times === 1, down = held ? finger = { n } : undefined, p = noteOf(n, holds), audio = await audioOf(n, holds);
  if (!audio || mine !== pressed) return;
  const sound = source(context, audio);
  let over = false;
  const now: Playing = { sound, context, from: 0, long: audio.length, end: () => { if (over) return; over = true; fadeOut(now.sound); key?.classList.remove('on'); if (playing === now) playing = undefined; draw(); } };
  takeTurn(now.end);
  sound.node.onended = now.end;
  now.from = context.currentTime;
  sound.node.start();
  key?.classList.add('on');
  playing = now;
  look(audio);
  requestAnimationFrame(frame);
  if (holds) { release = () => void letGo(now, p); if (finger !== down) release(); }
}
let release: (() => void) | undefined;
function lift() { finger = undefined; const go = release; release = undefined; go?.(); }
/** The key came up. Work out the note again, held for just this long. Up to now the two are the same, so nobody can hear the change. */
async function letGo(now: Playing, p: Patch) {
  if (now !== playing || now.letting) return;
  now.letting = true;
  const hold = Math.max(0.03, now.context.currentTime - now.from + 0.05), audio = hold < p.hold ? await render({ ...p, hold: Number(hold.toFixed(3)) }, () => now === playing) : undefined;
  if (!audio || now !== playing) return;
  const next = source(now.context, audio), at = now.context.currentTime + 0.01, old = now.sound;
  old.node.onended = null;
  if ((at - now.from) * RATE >= audio.length) { now.end(); return; }
  next.gain.gain.setValueAtTime(0, at);
  next.gain.gain.linearRampToValueAtTime(VOLUME, at + 0.004);
  old.gain.gain.setValueAtTime(VOLUME, at);
  old.gain.gain.linearRampToValueAtTime(0, at + 0.004);
  old.node.stop(at + 0.01);
  next.node.onended = now.end;
  next.node.start(at, at - now.from);
  now.sound = next;
  now.long = audio.length;
  look(audio);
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
function change(changes: Partial<Patch>, done: boolean, what: string, by = '') {
  const before = JSON.stringify(patch);
  patch = { ...patch, ...changes };
  const moved = JSON.stringify(patch) !== before;
  name = MINE;
  for (const f of refresh) f();
  $('what').textContent = what;
  // Letting go of a knob changes nothing, so its line stays lit
  if (moved) showCode(true, by);
  else if (by) $('line').textContent = write(patch, language).find((l) => l.id === by)?.text.trim() ?? '';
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
  if (light) $('line').textContent = (by ? lines.find((l) => l.id === by)?.text.trim() : lit[0]) ?? '';
  for (const b of document.querySelectorAll<HTMLElement>('#languages button')) b.ariaPressed = String(b.dataset.as === language);
  $('about').textContent = language === 'blip' ? 'This is the code you’re hearing. BLIP-64 is the museum’s own small language.' : 'The same sound for your own web page or game. There’s nothing to install.';
}

// ---- the racks

function module(rack: string, title: string) {
  const el = document.createElement('div');
  el.className = 'module';
  el.innerHTML = '<header><h3></h3></header><div class="face"></div>';
  el.querySelector('h3')!.textContent = title;
  $(rack).append(el);
  return el.querySelector<HTMLElement>('.face')!;
}
/** `line` is the line of code that this knob is all about. */
function knob(face: HTMLElement, k: MainKnob, label: string, line: string, say: (v: number) => string, long: (v: number) => string = say, even = false) {
  const title = face.previousElementSibling!.querySelector('h3')!.textContent!, name = title === label ? title : `${title} ${label.toLowerCase()}`;
  const d = dial(k, { label, name, say, even, rest: PLAIN[k], turned: (v, done) => change({ [k]: v }, done, `${name}: ${long(v)}`, line) });
  face.append(d.el);
  refresh.push(() => d.put(patch[k]));
}
/** A row of buttons, one for each kind of something. */
function kinds<T extends string>(all: readonly (readonly [T, label: string, path: string])[], name: string, is: () => T, pick: (kind: T, label: string) => void) {
  const row = document.createElement('div');
  row.className = 'kinds';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', name);
  for (const [kind, label, path] of all) {
    const b = document.createElement('button');
    b.ariaLabel = b.title = label;
    b.innerHTML = `<svg viewBox="0 0 24 18" aria-hidden="true"><path d="${path}"/></svg>`;
    b.onclick = () => pick(kind, label);
    refresh.push(() => { b.ariaPressed = String(is() === kind); });
    row.append(b);
  }
  return row;
}
/** A small picture of what a module does. */
function sketch(face: HTMLElement, at: (x: number) => number) {
  face.insertAdjacentHTML('beforeend', '<svg class="sketch" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path class="fill"/><path vector-effect="non-scaling-stroke"/></svg>');
  const [fill, path] = face.lastElementChild!.querySelectorAll('path');
  refresh.push(() => { const d = `M${Array.from({ length: 201 }, (_, x) => `${x} ${(57 - 53 * Math.max(0, Math.min(1, at(x / 200)))).toFixed(1)}`).join('L')}`; path.setAttribute('d', d); fill.setAttribute('d', `${d}L200 60L0 60Z`); });
}
const percent = (v: number) => `${Math.round(v * 100)}%`, big = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));
const waves = (v: number) => `${v.toLocaleString('en-US')} waves a second`, steps = (v: number) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)}` : '0');
const quick = (v: number) => (v < 0.995 ? `${Math.round(v * 1000)}ms` : `${v.toFixed(1)}s`), secs = (v: number) => `${v} seconds`;

type Type = Oscillator['type'];
const SHAPES = [['sine', 'Sine', 'M2 9C5 0 9 0 12 9S19 18 22 9'], ['triangle', 'Triangle', 'M2 9L7 3L17 15L22 9'], ['pulse', 'Pulse', 'M2 15V3H12V15H22V3'], ['noise', 'Noise', 'M2 9L4 4L6 14L8 7L10 11L12 2L14 16L16 6L18 12L20 5L22 10']] as const;
const LABELS: Record<Type, string> = { sine: 'sine', triangle: 'triangle', pulse: 'pulse', noise: 'noise', wavetable: 'wavetable' };
/** Coin flips to draw noise with, the same every time. */
const FLIPS = Array.from({ length: 48 }, (_, i) => (Math.sin(i * i * 12.9898 + 4) > 0 ? 1 : -1));
const shapeAt = (o: Oscillator, x: number) => ({ sine: Math.sin(2 * Math.PI * x), triangle: Math.abs(4 * (x % 1) - 2) - 1, pulse: x % 1 < o.width ? 1 : -1, noise: FLIPS[Math.min(47, Math.floor(x * 24))], wavetable: 0 })[o.type];

([0, 1] as const).forEach((i) => {
  const n = i + 1, title = `Osc ${n}`, face = module('generators', title), head = face.previousElementSibling!.querySelector('h3')!, tabs = document.createElement('div');
  let basic: Type = i ? 'triangle' : 'pulse';
  const osc = () => patch.osc[i];
  const set = (changes: Partial<Oscillator>, done: boolean, what: string, line = `mix${n}`) => change({ osc: patch.osc.map((o, k) => (k === i ? { ...o, ...changes } : o)) as Patch['osc'] }, done, `${title} ${what}`, line);
  // Choosing something for an oscillator that is off turns it on
  const awake = () => ({ on: true, ...(osc().level ? {} : { level: 0.8 }) });
  const turn = (type: Type) => set({ type, ...awake() }, true, `plays ${type === 'noise' || type === 'wavetable' ? '' : 'a '}${type === 'wavetable' ? 'its wavetable' : LABELS[type]}`);
  tabs.className = 'tabs';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', `${title} source`);
  for (const [label, table] of [['Basic', false], ['Wavetable', true]] as const) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => { if ((osc().type === 'wavetable') !== table) turn(table ? 'wavetable' : basic); };
    refresh.push(() => { b.ariaPressed = String((osc().type === 'wavetable') === table); });
    tabs.append(b);
  }
  head.after(tabs);
  const power = document.createElement('button');
  power.className = 'switch';
  power.setAttribute('role', 'switch');
  power.setAttribute('aria-label', title);
  power.onclick = () => set(osc().on ? { on: false } : awake(), true, osc().on ? 'is off' : 'is on');
  refresh.push(() => { power.setAttribute('aria-checked', String(osc().on)); face.classList.toggle('off', !osc().on); });
  head.after(power);

  // The wave: a picture of a basic shape, or bars to draw on
  const bars = document.createElement('canvas'), row = document.createElement('div'), shapes = kinds<Type>(SHAPES, `${title} shape`, () => osc().type, turn);
  bars.className = 'bars';
  row.className = 'pick';
  row.innerHTML = '<button>‹</button><span></span><button>›</button>';
  face.append(shapes, row, bars);
  let at = 0, last: [number, number] | undefined, focused = false;
  const which = () => WAVES.findIndex(([, w]) => w.every((v, k) => v === osc().wave[k]));
  const setWave = (wave: number[], done: boolean, what: string) => set({ wave, ...awake() }, done, `wave: ${what}`, `wave${n}`);
  [...row.querySelectorAll('button')].forEach((b, k) => {
    b.ariaLabel = `${title}, ${k ? 'next' : 'last'} wave`;
    b.onclick = () => { const w = which(), next = w < 0 ? 0 : (w + (k ? 1 : WAVES.length - 1)) % WAVES.length; setWave(WAVES[next][1], true, WAVES[next][0]); };
  });
  const paint = () => {
    const { g, w, h } = surface(bars), o = osc(), table = o.type === 'wavetable', wide = w / SIZE, middle = h / 2;
    bars.classList.toggle('draws', table);
    bars.tabIndex = table ? 0 : -1;
    bars.setAttribute('role', table ? 'application' : 'img');
    bars.setAttribute('aria-label', table ? `${title} wave, as 32 bars. Bar ${at + 1} is ${o.wave[at]}. Left and right pick a bar, and up and down move it.` : `Two waves of ${title}: ${LABELS[o.type]}`);
    row.querySelector('span')!.textContent = WAVES[which()]?.[0] ?? 'your own';
    if (table) { o.wave.forEach((v, k) => { const y = h - 3 - (v / 255) * (h - 6); g.fillStyle = focused && k === at ? '#fff' : '#78dc00'; g.fillRect(k * wide + 0.5, Math.min(y, middle), wide - 1, Math.max(2, Math.abs(y - middle))); }); return; }
    g.strokeStyle = '#78dc00';
    g.lineWidth = 2;
    g.lineJoin = 'round';
    g.beginPath();
    for (let x = 0; x < w; x += 0.5) g.lineTo(x, middle - shapeAt(o, (2 * x) / w) * (middle - 8));
    g.stroke();
  };
  new ResizeObserver(paint).observe(bars);
  const put = (e: PointerEvent) => {
    const box = bars.getBoundingClientRect(), k = Math.max(0, Math.min(SIZE - 1, Math.floor(((e.clientX - box.left) / box.width) * SIZE))), v = Math.max(0, Math.min(255, Math.round(255 * (1 - (e.clientY - box.top - 3) / (box.height - 6)))));
    const [k0, v0] = last ?? [k, v], wave = [...osc().wave];
    // Fill in the bars that a quick stroke jumps over
    for (let j = Math.min(k, k0); j <= Math.max(k, k0); j++) wave[j] = Math.round(k === k0 ? v : v0 + ((v - v0) * (j - k0)) / (k - k0));
    last = [k, v];
    setWave(wave, false, 'your own');
  };
  bars.onpointerdown = (e) => { if (osc().type !== 'wavetable') return; bars.setPointerCapture(e.pointerId); last = undefined; put(e); };
  bars.onpointermove = (e) => { if (last) put(e); };
  bars.onpointerup = bars.onpointercancel = () => { if (last) { last = undefined; setWave(osc().wave, true, WAVES[which()]?.[0] ?? 'your own'); } };
  bars.onfocus = () => { focused = bars.matches(':focus-visible'); paint(); };
  bars.onblur = () => { focused = false; paint(); };
  bars.onkeydown = (e) => {
    const along = { ArrowLeft: -1, ArrowRight: 1 }[e.key], up = { ArrowUp: 16, ArrowDown: -16 }[e.key];
    if ((!along && !up) || osc().type !== 'wavetable') return;
    e.preventDefault();
    focused = true;
    if (along) { at = (at + along + SIZE) % SIZE; paint(); return; }
    const wave = [...osc().wave];
    wave[at] = Math.max(0, Math.min(255, wave[at] + up!));
    setWave(wave, true, `bar ${at + 1} is ${wave[at]}`);
  };

  // Its knobs. Some only make sense for one kind of wave
  const has: [HTMLElement, readonly Type[]][] = [];
  const add = (k: OscKnob, label: string, line: string, say: (v: number) => string, long = say, types: readonly Type[] = TYPES, even = false) => {
    const name = `${title} ${label === 'PWM' ? label : label.toLowerCase()}`, d = dial(k, { label, name, say, even, rest: k === 'level' ? 0.8 : OSC[k], turned: (v, done) => set({ [k]: v }, done, `${name.slice(title.length + 1)}: ${long(v)}`, line + n) });
    face.append(d.el);
    has.push([d.el, types]);
    refresh.push(() => d.put(osc()[k]));
  };
  const half = (v: number) => `${steps(v)} half steps`;
  add('level', 'Level', 'mix', percent);
  add('tune', 'Tune', 'hz', steps, half);
  add('fine', 'Fine', 'hz', steps, (v) => `${steps(v)} hundredths of a half step`, ['sine', 'triangle', 'pulse', 'wavetable']);
  add('bend', 'Bend', 'hz', steps, (v) => (v ? `starts ${Math.abs(v)} half steps ${v > 0 ? 'higher' : 'lower'}` : 'none'));
  add('glide', 'Glide', 'hz', quick, (v) => `bends for ${secs(v)}`, TYPES, true);
  add('width', 'Width', 'mix', percent, (v) => `up for ${percent(v)} of each wave`, ['pulse']);
  add('pwm', 'PWM', 'width', percent, (v) => `the width moves ${percent(v)}`, ['pulse']);
  add('rate', 'Rate', 'width', (v) => `${v}`, (v) => `the width moves ${v} times a second`, ['pulse'], true);
  refresh.push(() => {
    const { type } = osc();
    if (type !== 'wavetable') basic = type;
    shapes.hidden = type === 'wavetable';
    row.hidden = type !== 'wavetable';
    for (const [el, types] of has) el.hidden = !types.includes(type);
    paint();
  });
});

{
  const face = module('shapers', 'Envelope');
  sketch(face, (x) => loudness(patch, x * Math.max(0.05, patch.sustain ? patch.hold + patch.release : lasts(patch))));
  knob(face, 'attack', 'Attack', 'loud', quick, (v) => `rises for ${secs(v)}`, true);
  knob(face, 'decay', 'Decay', 'loud', quick, (v) => `falls for ${secs(v)}`, true);
  knob(face, 'sustain', 'Sustain', 'loud', percent, (v) => (v ? `stays at ${percent(v)}` : 'falls to silence'));
  knob(face, 'release', 'Release', 'release', quick, (v) => `fades for ${secs(v)} after you let go`, true);
  knob(face, 'hold', 'Hold', 'release', quick, (v) => `the Play button holds the key for ${secs(v)}`, true);
}
{
  const face = module('shapers', 'Filter'), PICTURES = { off: 'M4 9H20', low: 'M2 5H11C15 5 16 9 18 16', high: 'M22 5H13C9 5 8 9 6 16', band: 'M2 16C8 16 9 4 12 4S16 16 22 16', notch: 'M2 5H7C10 5 11 16 12 16S14 5 17 5H22' }, NAMES = { off: 'Off', low: 'Low-pass', high: 'High-pass', band: 'Band-pass', notch: 'Notch' };
  face.previousElementSibling!.querySelector('h3')!.after(kinds(FILTERS.map((f) => [f, NAMES[f], PICTURES[f]] as const), 'Filter type', () => patch.filter, (filter, label) => change({ filter }, true, `Filter: ${label.toLowerCase()}`, 'filter')));
  // From 40 to 16,000 waves a second, an octave taking the same room everywhere
  // Up the picture, each doubling takes the same room too, so that a ringing peak fits
  sketch(face, (x) => (20 * Math.log10(Math.max(1e-6, through(patch, 40 * 400 ** x))) + 32) / 56);
  knob(face, 'cutoff', 'Cutoff', 'cutoff', big, waves, true);
  knob(face, 'resonance', 'Resonance', 'ring', percent);
  knob(face, 'env', 'Envelope', 'cutoff', steps, (v) => (v ? `opens it ${steps(v)} octaves` : 'leaves it alone'));
  refresh.push(() => face.classList.toggle('off', patch.filter === 'off'));
}
knob(module('effects', 'Crush'), 'crush', 'Crush', 'crush', (v) => (v ? String(v) : 'off'), (v) => (v ? `${sides(v) * 2 + 1} levels` : 'off'));
{
  const face = module('effects', 'Repeat');
  knob(face, 'times', 'Times', 'times', String);
  knob(face, 'step', 'Climb', 'step', steps, (v) => `${steps(v)} half steps each time`);
}
{
  const face = module('effects', 'Echo');
  knob(face, 'echo', 'Amount', 'echo', percent);
  knob(face, 'delay', 'Delay', 'back', quick, secs);
}

// ---- the keyboard: an octave down, and an octave up. The letters start on the sound just as it is

const keys = new Map<number, HTMLElement>(), LETTERS = 'awsedftgyhujk', NOTES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
for (let n = -12; n <= 12; n++) {
  const key = document.createElement('button'), note = NOTES[(n + 12) % 12];
  key.className = `${note.includes('sharp') ? 'black' : ''}${n < 0 ? ' low' : ''}`;
  key.setAttribute('aria-label', n ? `${note}, ${Math.abs(n)} half step${Math.abs(n) > 1 ? 's' : ''} ${n > 0 ? 'higher' : 'lower'}` : `${note}, just as it is`);
  if (LETTERS[n]) key.innerHTML = `<kbd>${LETTERS[n]}</kbd>`;
  key.onpointerdown = (e) => { if (e.button) return; if (key.hasPointerCapture(e.pointerId)) key.releasePointerCapture(e.pointerId); void strike(n, true); };
  key.onpointerenter = (e) => { if (e.buttons & 1 && e.pointerType === 'mouse' && finger) void strike(n, true); };
  // Enter and Space press a key too, and those clicks come with no pointer
  key.onclick = (e) => { if (!e.detail) void strike(n); };
  keys.set(n, key);
  $('keys').append(key);
}
document.addEventListener('keydown', (e) => {
  // Further down the page, the keys are for reading
  if (e.repeat || $('synth').getBoundingClientRect().bottom < 120 || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest('select,textarea,input')) return;
  const n = e.key.length === 1 ? LETTERS.indexOf(e.key.toLowerCase()) : -1;
  if (n >= 0) void strike(n, true);
  else if (e.key === ' ' && !(e.target as Element).closest('button,a,pre')) { e.preventDefault(); $('play').click(); }
});

document.addEventListener('keyup', (e) => { if (finger && LETTERS[finger.n] === e.key.toLowerCase()) lift(); });
for (const up of ['pointerup', 'pointercancel', 'blur']) addEventListener(up, () => { if (finger) lift(); });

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

lessons({ render, load: (p) => { begin(MINE, tidy(p)!, true); $('synth').scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' }); } });
