import { fillSlot, renderSlot, slotCycles, slotSeconds } from './engines/slot.ts';
import type { DacStream } from './engines/types.ts';
import { exhibits } from './exhibits/index.ts';
import { WAVES } from './exhibits/stargate-data.ts';
import type { Params, Sound } from './exhibits/types.ts';
import { run } from './recipes/client.ts';
import { newIssue } from './lib/github.ts';
import { WORDS, type RecipeSlider } from './recipes/runtime.ts';
import { encodeWav, streamToAudio } from './lib/audio.ts';
import { seconds, times, type Dial, type Step } from './analysis/kit.ts';
import { drawClose, drawPeaks, drawPitch, measurePeaks, surface, type Peaks } from './lib/scope.ts';

const RATE = 48000;
const MAX_SECONDS = 30;
const longest = () => sound.seconds ?? MAX_SECONDS;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = (id: string) => $<HTMLCanvasElement>(id);

const WAVE_NAMES: Record<keyof typeof WAVES, string> = {
  sine72: 'Sine, 72 samples', sine16: 'Sine, 16 samples', sine8: 'Sine, 8 samples', soft16: 'Soft sine, 16 samples',
  bright16: 'Bright, 16 samples', square16: 'Square, 16 samples', step8: 'Steps, 8 samples',
};

/** Each game has its own page, which names the game to show. */
const { game } = exhibits.find((e) => e.game.id === document.body.dataset.game)!;

let sound: Sound = game.sounds[0];
let params: Params = structuredClone(sound.params);
/** Which tab is open: 0 for the controls, then the sound's recipes in order. */
let tab = 0;
/** Recipe edits by tab. They are thrown away when the controls change, because the code is then rewritten. */
let drafts = new Map<number, string>();
let code = '';
/** Settles once the latest change has been rendered. False if it failed or was overtaken. */
let ready: Promise<boolean> = Promise.resolve(true);
const list = (key: 'wave' | 'pattern') => (params[key] as number[] | undefined) ?? [];
let audio: Float32Array<ArrayBuffer> = new Float32Array(1);
let context: AudioContext | undefined;
let playing: { node: AudioBufferSourceNode; started: number; stage: Heard; length: number } | undefined;

/** A voice passes through three stages. The last is the finished sound, which every other kind of sound has too. */
const STAGES = { before: 'Play the Source Recording', even: 'Play the Evened-Out Voice', after: 'Play the Chip' };
type Stage = keyof typeof STAGES;
const stageIds = Object.keys(STAGES) as Stage[];
/** Something that can be heard: a stage, or a step of the explanation by its number. */
type Heard = Stage | number;
const early: Record<'before' | 'even', Float32Array<ArrayBuffer>> = { before: new Float32Array(0), even: new Float32Array(0) };

// ---- playback

function stop() {
  if (!playing) return;
  playing.node.onended = null;
  playing.node.stop();
  const { stage } = playing;
  playing = undefined;
  $('play').textContent = 'Play';
  $(`play-${stage}`).textContent = typeof stage === 'number' ? `Play step ${stage + 1}` : STAGES[stage];
  if (typeof stage === 'number') drawStep(stage); else drawScope();
}

function play(stage: Heard = 'after') {
  stop();
  const heard = typeof stage === 'number' ? hearStep(stage) : stage === 'after' ? audio : early[stage];
  if (!heard.length) return;
  context ??= new AudioContext();
  void context.resume();
  const buffer = context.createBuffer(1, heard.length, RATE);
  buffer.copyToChannel(heard, 0);
  const node = context.createBufferSource();
  const gain = context.createGain();
  gain.gain.value = 0.4;
  node.buffer = buffer;
  node.connect(gain).connect(context.destination);
  node.onended = stop;
  node.start();
  playing = { node, started: context.currentTime, stage, length: heard.length };
  if (stage === 'after') $('play').textContent = 'Stop';
  $(`play-${stage}`).textContent = 'Stop';
  requestAnimationFrame(tick);
}

function tick() {
  if (!playing) return;
  if (typeof playing.stage === 'number') drawStep(playing.stage); else drawScope();
  requestAnimationFrame(tick);
}

// ---- drawing

let peaks: Peaks = [];
let stagePeaks: Record<Stage, Peaks> = { before: [], even: [], after: [] };
function measure() {
  peaks = measurePeaks(audio, canvas('scope').clientWidth);
  if (!$('chain').hidden && !tab) {
    const wave = (stage: Stage) => measurePeaks(stage === 'after' ? audio : early[stage], canvas(stage).clientWidth);
    stagePeaks = { before: wave('before'), even: wave('even'), after: wave('after') };
  }
}

function drawScope() {
  const at = (stage: Stage) => (playing?.stage === stage && context ? ((context.currentTime - playing.started) * RATE) / playing.length : -1);
  drawPeaks(canvas('scope'), peaks, at('after'));
  if (!$('chain').hidden && !tab) for (const stage of stageIds) drawPeaks(canvas(stage), stagePeaks[stage], at(stage));
}

function drawBars(id: string, values: number[], fromMiddle: boolean) {
  const { g, w, h } = surface(canvas(id));
  const step = w / values.length;
  g.fillStyle = '#78dc00';
  values.forEach((v, i) => {
    const y = h - (v / 255) * h;
    const base = fromMiddle ? h / 2 : h;
    g.fillRect(i * step, Math.min(y, base), Math.max(1, step - 1), Math.max(2, Math.abs(base - y)));
  });
}

function drawEditors() {
  if (params.wave) drawBars('wave', list('wave'), true);
  if (params.pattern) drawBars('pattern', list('pattern'), false);
}

// ---- the explanation

interface Shown { step: Step; canvas: HTMLCanvasElement; stream?: DacStream; before?: DacStream; audio?: Float32Array<ArrayBuffer>; peaks?: Peaks; wide?: number }
let shown: Shown[] = [];
let explained = '';
const CAPTIONS = { close: 'A close look at the first few moments', loudest: 'A close look at the loudest moment', pitch: 'Pitch from start to end, high at the top', whole: 'The whole step, from start to end' };

/** Work a step out the first time it is needed. Some last half a minute, so none are made until they are close to the screen. */
function hearStep(i: number) {
  const s = shown[i];
  s.stream ??= s.step.render(longest() * game.clock, game.clock);
  return s.audio ??= streamToAudio(s.stream, game.clock, RATE);
}

function drawStep(i: number) {
  const s = shown[i];
  if (!s?.canvas.clientWidth) return;
  const heard = hearStep(i);
  const done = playing?.stage === i && context ? ((context.currentTime - playing.started) * RATE) / playing.length : -1;
  const { picture } = s.step;
  if (typeof picture !== 'string' && 'close' in picture) drawClose(s.canvas, s.stream!, picture.close, picture.loudest, s.before ??= s.step.before?.(longest() * game.clock, game.clock));
  else if (typeof picture !== 'string') drawPitch(s.canvas, picture.pitch, done);
  else {
    if (s.wide !== s.canvas.clientWidth) { s.wide = s.canvas.clientWidth; s.peaks = measurePeaks(heard, s.wide); }
    drawPeaks(s.canvas, s.peaks!, done);
  }
}

const nearby = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { nearby.unobserve(e.target); drawStep(shown.findIndex((s) => s.canvas === e.target)); }
}, { rootMargin: '200px' });

/** The slider of a step. Moving it redraws the step, and plays it unless playing after changes is off. */
function dialFor(i: number, { label, min, max, start, at }: Dial) {
  const row = document.createElement('label');
  row.className = 'dial';
  row.innerHTML = '<span></span> <output></output><input type="range">';
  row.querySelector('span')!.textContent = label;
  const input = row.querySelector('input')!, output = row.querySelector('output')!;
  Object.assign(input, { min: String(min), max: String(max), value: String(start) });
  const show = () => {
    const { note, ...step } = at(Number(input.value));
    output.textContent = `${input.value}: ${note}`;
    input.setAttribute('aria-valuetext', output.textContent);
    return step;
  };
  show();
  let frame = 0;
  input.oninput = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const s = shown[i];
      if (!s || !row.isConnected) return;
      Object.assign(s, { step: { ...s.step, ...show() }, stream: undefined, audio: undefined, wide: undefined });
      if ($<HTMLInputElement>('auto').checked) play(i); else { stop(); drawStep(i); }
    });
  };
  return row;
}

let waiting = 0;
/** Rewrite the explanation once the controls have settled. */
function explainSoon() { clearTimeout(waiting); waiting = window.setTimeout(explain, 200); }

function explain() {
  const now = sound.name + JSON.stringify(params);
  if (now === explained) return;
  explained = now;
  if (typeof playing?.stage === 'number') stop();
  const { steps, tries } = sound.engine.explain(params, game.clock);
  nearby.disconnect();
  shown = [];
  $('analysis-steps').replaceChildren(...steps.map((step, i) => {
    const li = document.createElement('li');
    const kind = typeof step.picture === 'string' ? 'whole' : 'pitch' in step.picture ? 'pitch' : step.picture.loudest ? 'loudest' : 'close';
    li.innerHTML = `<div><h3></h3><p></p><button id="play-${i}">Play step ${i + 1}</button></div><figure><canvas role="img"></canvas><figcaption>${CAPTIONS[kind]}</figcaption></figure>`;
    li.querySelector('h3')!.textContent = step.title;
    li.querySelector('p')!.textContent = step.text;
    const canvas = li.querySelector('canvas')!;
    canvas.setAttribute('aria-label', `${CAPTIONS[kind]}: ${step.title}`);
    canvas.onclick = li.querySelector('button')!.onclick = () => void togglePlay(i);
    shown.push({ step, canvas });
    if (step.dial) li.querySelector('button')!.before(dialFor(i, step.dial));
    return li;
  }));
  for (const { canvas } of shown) nearby.observe(canvas);

  const slot = sound.slot;
  const cut = slot && sound.engine.render(params, slotCycles(slot, game.clock) * 1.1, game.clock).truncated;
  $('analysis-end').textContent = !steps.length ? 'There is nothing to hear with these settings.'
    : `That’s the whole sound.${!slot ? '' : slot.repeats > 1 ? ` In the game it starts ${times(slot.repeats)}, ${seconds(slotSeconds(slot) / slot.repeats)} apart.` : cut ? ` In the game you may hear less of it, because other sounds can cut in after ${seconds(slotSeconds(slot))}.` : ''}`;

  $('tries').hidden = !tries.length;
  $('try-list').replaceChildren(...tries.map(({ text, set }) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.textContent = 'Show me';
    b.onclick = async () => {
      for (const [key, value] of Object.entries(set)) if (value !== undefined) params[key] = structuredClone(value);
      view(0);
      document.querySelector('.screen')!.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      if (await ready) play();
    };
    const words = document.createElement('p');
    words.textContent = text;
    li.append(words, b);
    return li;
  }));
}

/** Drag across a canvas to set values, filling in any columns the pointer skipped. */
function drawable(id: string, get: () => number[]) {
  const c = canvas(id);
  let last: { i: number; v: number } | undefined;
  const move = (e: PointerEvent) => {
    const values = get();
    const r = c.getBoundingClientRect();
    const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));
    const i = clamp(Math.floor(((e.clientX - r.left) / r.width) * values.length), values.length - 1);
    const v = Math.round(clamp(1 - (e.clientY - r.top) / r.height, 1) * 255);
    const from = last ?? { i, v };
    const span = Math.abs(i - from.i);
    for (let k = 0; k <= span; k++) values[from.i + Math.sign(i - from.i) * k] = span ? Math.round(from.v + ((v - from.v) * k) / span) : v;
    last = { i, v };
    update();
  };
  c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); move(e); });
  c.addEventListener('pointermove', (e) => { if (last) move(e); });
  const done = () => { if (last) { last = undefined; changed(); } };
  c.addEventListener('pointerup', done);
  c.addEventListener('pointercancel', done);
}

// ---- state

function sameWave(a: number[], b: number[]) { return a.length === b.length && a.every((v, i) => v === b[i]); }

const slotted = () => sound.slot !== undefined && $<HTMLInputElement>('slot').checked;

/** Put newly rendered sound on the page. */
function show(stream: DacStream, original: boolean) {
  stop();
  audio = streamToAudio(stream, game.clock, RATE);
  measure();
  drawScope();
  $('status').textContent = `${(audio.length / RATE).toFixed(2)} seconds${stream.truncated ? ` (cut off at ${longest()})` : ''}, ${original ? 'original settings' : 'modified'}`;
  $<HTMLButtonElement>('reset').disabled = original;
}

const loaded = new Set<Sound>();
/** Fetch a sound's recording, then show it if it is still the one chosen. */
async function load(wanted: Sound): Promise<boolean> {
  stop();
  audio = new Float32Array(0);
  early.before = early.even = audio;
  measure();
  drawScope();
  $('status').textContent = 'Loading the recording';
  try {
    await wanted.engine.recording!.load();
  } catch {
    if (wanted === sound) $('status').textContent = 'The recording did not load. Try again?';
    return false;
  }
  loaded.add(wanted);
  if (wanted !== sound) return false;
  update();
  return ready;
}

/** Re-render the sound and refresh the page to match the current settings. */
function update() {
  if (sound.engine.recording && !loaded.has(sound)) { ready = load(sound); return; }
  if (tab) ready = updateRecipe();
  else { updateControls(); ready = Promise.resolve(true); }
}

const originalCode = () => sound.recipes(sound.params)[tab - 1].code;

async function updateRecipe(): Promise<boolean> {
  const current = code;
  const slot = slotted() ? sound.slot! : undefined;
  const reply = await run({ code, clock: game.clock, maxCycles: slot ? slotCycles(slot, game.clock) : longest() * game.clock, bits: sound.engine.recording?.bits(params, game.clock) });
  if (!reply || code !== current || !tab) return false;
  const silent = reply.error === undefined && !reply.result.stream.times.length;
  if (reply.error !== undefined || silent) {
    const { error, line } = reply.error !== undefined ? reply : { error: 'This recipe makes no sound yet.' };
    $('code-error').textContent = line ? `Line ${line}: ${error}` : error;
    $<HTMLButtonElement>('reset').disabled = false;
    return false;
  }
  $('code-error').textContent = '';
  $('analysis-edited').hidden = code === sound.recipes(params)[tab - 1].code;
  const { stream, sliders } = reply.result;
  showRecipeSliders(sliders);
  // A voice's controls also change the bits that its recipe is given.
  const sameBits = !sound.engine.recording || JSON.stringify(params) === JSON.stringify(sound.params);
  show(slot ? fillSlot(stream, slot, game.clock) : stream, code === originalCode() && sameBits);
  return true;
}

/** Rewrite the starting value in a recipe's `slider('Label', value, ...)`. */
function setSlider(source: string, label: string, value: string): string {
  const at = source.indexOf(`slider('${label}',`);
  if (at < 0) return source;
  const from = at + `slider('${label}',`.length;
  return source.slice(0, from) + source.slice(from).replace(/^\s*[^,)]+/, ` ${value}`);
}

function editCode(next: string) {
  code = next;
  drafts.set(tab, next);
  if (codeBox.value !== next) codeBox.value = next;
}

let sliderShape = '';
function showRecipeSliders(sliders: RecipeSlider[]) {
  const shape = JSON.stringify(sliders.map(({ value: _, ...rest }) => rest));
  $('recipe-settings').hidden = !sliders.length;
  if (shape !== sliderShape) {
    sliderShape = shape;
    $('recipe-sliders').replaceChildren(...sliders.map((s, i) => {
      const div = document.createElement('div');
      div.className = 'slider';
      div.innerHTML = `<label for="r-${i}"></label><output for="r-${i}"></output><input type="range" id="r-${i}">`;
      div.querySelector('label')!.textContent = s.label;
      const input = div.querySelector('input')!;
      Object.assign(input, { min: String(s.min), max: String(s.max), step: String(s.step) });
      input.oninput = () => {
        editCode(setSlider(code, s.label, input.value));
        div.querySelector('output')!.textContent = input.value;
        update();
      };
      input.onchange = changed;
      return div;
    }));
  }
  document.querySelectorAll('#recipe-sliders .slider').forEach((div, i) => {
    const input = div.querySelector('input')!;
    if (document.activeElement !== input) input.value = String(sliders[i].value);
    div.querySelector('output')!.textContent = String(sliders[i].value);
  });
}

/** The controls that the recipe drafts were written from. */
let draftsFor = '';
function updateControls() {
  const now = JSON.stringify(params);
  if (now !== draftsFor) { drafts = new Map(); draftsFor = now; }
  const stages = sound.engine.recording?.stages(params, game.clock);
  if (stages) for (const stage of ['before', 'even'] as const) early[stage] = stages[stage].map((v) => v * 0.95);
  const stream = slotted()
    ? renderSlot(sound.engine, params, sound.slot!, game.clock)
    : sound.engine.render(params, longest() * game.clock, game.clock);
  show(stream, JSON.stringify(params) === JSON.stringify(sound.params));
  drawEditors();
  $('analysis-edited').hidden = true;
  explainSoon();

  const text = $<HTMLInputElement>('pattern-text');
  if (document.activeElement !== text) text.value = list('pattern').join(' ');
  const match = (Object.keys(WAVES) as (keyof typeof WAVES)[]).find((k) => sameWave(WAVES[k], list('wave')));
  $<HTMLSelectElement>('wave-preset').value = match ?? 'custom';
  for (const s of sound.engine.sliders) {
    const value = (params[s.key] as number | undefined) ?? 0;
    const input = $<HTMLInputElement>(`s-${s.key}`);
    if (s.toggle) { input.checked = value === 1; continue; }
    input.value = String(value);
    $(`o-${s.key}`).textContent = s.format ? s.format(value) : String(value);
  }
}

/** Call once a tweak is finished, so dragging doesn't retrigger the sound constantly. */
async function changed() {
  const latest = ready;
  if ((await latest) && latest === ready && $<HTMLInputElement>('auto').checked) play();
}

function buildSliders() {
  $('sliders').replaceChildren();
  for (const s of sound.engine.sliders) {
    const div = document.createElement('div');
    div.className = s.toggle ? 'slider toggle' : 'slider';
    const hint = `<p class="hint" id="h-${s.key}">${s.hint}</p>`;
    div.innerHTML = s.toggle
      ? `<label><input type="checkbox" id="s-${s.key}" aria-describedby="h-${s.key}"> ${s.label}</label>${hint}`
      : `<label for="s-${s.key}">${s.label}</label><output id="o-${s.key}" for="s-${s.key}"></output>
      <input type="range" id="s-${s.key}" min="${s.min}" max="${s.max}" aria-describedby="h-${s.key}">${hint}`;
    $('sliders').append(div);
    const input = div.querySelector('input')!;
    input.oninput = () => {
      if (s.toggle && !input.checked) {
        if (s.key in sound.params) params[s.key] = 0; else delete params[s.key];
      } else params[s.key] = s.toggle ? 1 : input.valueAsNumber;
      update();
    };
    input.onchange = changed;
  }
}

const link = (text: string, href: string) => Object.assign(document.createElement('a'), { textContent: text, href });

function select(next: Sound) {
  sound = next;
  params = structuredClone(next.params);
  $('views').replaceChildren(...['All controls', ...next.recipes(params).map((r) => r.name)].map((name, i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => view(i);
    return b;
  }));
  $('wave-editor').hidden = !params.wave;
  $('pattern-editor').hidden = !params.pattern;
  $('chain').hidden = !next.engine.recording;
  const learn = document.getElementById('learn') as HTMLAnchorElement | null; // only on Sinistar's page
  if (learn) { learn.hidden = !next.recreated; learn.hash = next.slug; }
  $('links').hidden = !next.links;
  $('links').replaceChildren(...(next.links ?? []).map((x) => (typeof x === 'string' ? x : link(x[0], x[1].startsWith('http') ? x[1] : import.meta.env.BASE_URL + x[1]))));
  $('help').hidden = !sound.name.startsWith('Sound ');
  $<HTMLAnchorElement>('help-link').href = newIssue('correction.yml', `${game.title}: ${sound.name}`);
  $('slot-label').hidden = !sound.slot;
  if (sound.slot) {
    const { repeats } = sound.slot;
    $('slot-text').textContent = `Stop after the game’s time slot (${slotSeconds(sound.slot).toFixed(2)} s${repeats > 1 ? `, ${repeats} plays` : ''})`;
  }
  buildSliders();
  document.title = `${next.name} - ${game.title} - Digital Sound Museum`;
  $('sound-name').textContent = next.recreated ? `${next.name}*` : next.name;
  $('note').textContent = next.note;
  const picture = $<HTMLImageElement>('picture');
  picture.hidden = !next.picture;
  if (next.picture) {
    picture.src = import.meta.env.BASE_URL + next.picture;
    picture.alt = `${game.title} screenshot: ${next.name}`;
  }
  document.querySelectorAll<HTMLButtonElement>('#sounds button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.sound === next.name)));
  drafts = new Map();
  view(0);
}

/** Open a tab. Recipes are written from the current controls, unless they have been edited since. */
function view(next: number) {
  tab = next;
  $('recipe-panel').hidden = !tab;
  $('control-panel').hidden = tab > 0;
  document.querySelectorAll('#views button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === tab)));
  if (tab) {
    code = drafts.get(tab) ?? sound.recipes(params)[tab - 1].code;
    codeBox.value = code;
    codeBox.scrollTop = 0;
  }
  update();
}

// ---- build the page

$<HTMLSourceElement>('logo-still').srcset = import.meta.env.BASE_URL + game.logo.still;
$<HTMLImageElement>('logo').src = import.meta.env.BASE_URL + game.logo.moving;
$<HTMLImageElement>('logo').alt = game.title;
$('credit').textContent = `${game.credit}, ${game.year}`;
for (const [name, sounds] of game.groups) {
  const group = document.createElement('div');
  const heading = document.createElement('h2');
  heading.textContent = name;
  group.append(heading);
  for (const s of sounds.map((n) => game.sounds.find((x) => x.name === n)!)) {
    const b = document.createElement('button');
    b.dataset.sound = s.name;
    const icon = document.createElement(s.icon ? 'img' : 'span');
    icon.className = 'icon';
    if (icon instanceof HTMLImageElement) { icon.src = import.meta.env.BASE_URL + s.icon; icon.alt = ''; }
    b.append(icon, s.recreated ? `${s.name}*` : s.name);
    b.onclick = async () => { history.replaceState(null, '', `#${s.slug}`); select(s); if (await ready) play(); };
    group.append(b);
  }
  $('sounds').append(group);
}
for (const text of game.notes.text) {
  const p = document.createElement('p');
  p.textContent = text;
  $('notes-text').append(p);
}
if (game.notes.more) {
  const [before, name, page] = game.notes.more;
  const p = document.createElement('p');
  p.append(before, ' ', link(name, import.meta.env.BASE_URL + page), '.');
  $('notes-text').append(p);
}
for (const [name, value] of game.notes.specs) {
  const dt = document.createElement('dt');
  const dd = document.createElement('dd');
  dt.textContent = name;
  dd.textContent = value;
  $('specs').append(dt, dd);
}
for (const text of game.makers.text) {
  const p = document.createElement('p');
  p.textContent = text;
  $('makers-text').append(p);
}
const sources = document.createElement('p');
sources.append('Sources: ', ...game.makers.sources.flatMap(([name, href], i) => [i ? ', ' : '', link(name, href)]), '.');
$('makers-text').append(sources);
const correct = document.createElement('p');
correct.append('Know more, or see a mistake? ', link('Tell us on GitHub', newIssue('correction.yml', `${game.title}: credits`)), '.');
$('makers-text').append(correct);
for (const [name, work, href] of game.makers.people) {
  const dt = document.createElement('dt');
  const dd = document.createElement('dd');
  dt.append(href ? link(name, href) : name);
  dd.textContent = work;
  $('makers').append(dt, dd);
}
const waves = $<HTMLSelectElement>('wave-preset');
for (const [value, name] of Object.entries(WAVE_NAMES)) waves.add(new Option(name, value));
const custom = new Option('Custom', 'custom');
custom.disabled = true;
waves.add(custom);
waves.onchange = () => { params.wave = [...WAVES[waves.value as keyof typeof WAVES]]; update(); changed(); };

const codeBox = $<HTMLTextAreaElement>('code');
let typing = 0;
codeBox.oninput = () => {
  editCode(codeBox.value);
  clearTimeout(typing);
  typing = window.setTimeout(() => { if (tab) { update(); void changed(); } }, 500);
};
for (const [example, meaning] of WORDS) {
  const dt = document.createElement('dt');
  const dd = document.createElement('dd');
  dt.textContent = example;
  dd.textContent = meaning;
  $('words').append(dt, dd);
}

const patternText = $<HTMLInputElement>('pattern-text');
patternText.oninput = () => {
  const values = patternText.value.split(/[\s,]+/).filter(Boolean).map(Number);
  const ok = values.length > 0 && values.length <= 64 && values.every((v) => Number.isInteger(v) && v >= 0 && v <= 255);
  patternText.setCustomValidity(ok ? '' : 'Enter 1 to 64 whole numbers from 0 to 255');
  if (ok) { params.pattern = values; update(); }
};
patternText.onchange = () => { if (patternText.reportValidity()) changed(); };

drawable('wave', () => list('wave'));
drawable('pattern', () => list('pattern'));
$('slot').onchange = () => { update(); changed(); };
const togglePlay = async (stage: Heard = 'after') => { const again = playing?.stage === stage; stop(); if (!again && (await ready)) play(stage); };
for (const stage of stageIds) for (const id of [stage, `play-${stage}`]) $(id).onclick = () => void togglePlay(stage);
$('play').onclick = () => void togglePlay();
$('scope').onclick = () => void togglePlay();
$('reset').onclick = () => {
  params = structuredClone(sound.params);
  patternText.setCustomValidity('');
  drafts = new Map();
  view(tab);
  void changed();
};
$('download').onclick = () => {
  const url = URL.createObjectURL(new Blob([encodeWav(audio, RATE)], { type: 'audio/wav' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${game.title}-${sound.name}${tab > 1 ? '-modern' : ''}${$<HTMLButtonElement>('reset').disabled ? '' : '-tweaked'}${slotted() ? '-slot' : ''}.wav`.toLowerCase().replace(/[!,]/g, '').replaceAll(' ', '-');
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
new ResizeObserver(() => { measure(); drawScope(); if (!tab) drawEditors(); shown.forEach((s, i) => { if (s.stream) drawStep(i); }); }).observe(document.body);
/** The address can name a sound, as in /stargate/#mutant-shot. */
const fromAddress = () => game.sounds.find((s) => s.slug === location.hash.slice(1)) ?? game.sounds[0];
window.addEventListener('hashchange', () => select(fromAddress()));
select(fromAddress());
