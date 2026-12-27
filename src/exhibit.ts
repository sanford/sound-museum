import { fillSlot, renderSlot, slotCycles, slotSeconds } from './engines/slot.ts';
import type { DacStream } from './engines/types.ts';
import { exhibits } from './exhibits/index.ts';
import { WAVES } from './exhibits/stargate-data.ts';
import type { Params, Sound } from './exhibits/types.ts';
import { run } from './recipes/client.ts';
import { newIssue } from './lib/github.ts';
import { WORDS, type RecipeSlider } from './recipes/runtime.ts';
import { encodeWav, nextRise, peakOf, streamToAudio } from './lib/audio.ts';
import { seconds, times, type Dial, type Step, type Try } from './analysis/kit.ts';
import { createPlayer, fadeOut, hush, RATE, sharedContext, source, takeTurn, VOLUME, type Player } from './lib/player.ts';
import { drawClose, drawPeaks, drawPitch, measurePeaks, surface, type Peaks } from './lib/scope.ts';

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
/** The player at the top of the page, which has the finished sound. */
let player: Player | undefined;
/** What else is playing: a stage of a voice, or a step of the explanation. `from` is the sample at which it was at time `started`. */
let playing: { node: AudioBufferSourceNode; gain: GainNode; started: number; from: number; stage: Heard; heard: Float32Array } | undefined;
const position = () => (playing ? playing.from + (playing.node.context.currentTime - playing.started) * RATE : -1);

/** A voice passes through three stages. The last is the finished sound, which every other kind of sound has too. */
const STAGES = { before: 'Play the Source Recording', even: 'Play the Evened-Out Voice', after: 'Play the Chip' };
type Stage = keyof typeof STAGES;
const stageIds = Object.keys(STAGES) as Stage[];
/** Something that can be heard outside the player: an earlier stage, or a step of the explanation by its number. */
type Heard = 'before' | 'even' | number;
const early: Record<'before' | 'even', Float32Array<ArrayBuffer>> = { before: new Float32Array(0), even: new Float32Array(0) };

// ---- playback

function stop() {
  if (!playing) return;
  fadeOut(playing);
  const { stage } = playing;
  playing = undefined;
  $(`play-${stage}`).textContent = typeof stage === 'number' ? `Play step ${stage + 1}` : STAGES[stage];
  if (typeof stage === 'number') drawStep(stage); else drawChain();
}

/** Swap the step that is playing for its new version without a click: both cross zero on the way up as one hands over to the other. */
function handOver(stage: number) {
  if (playing?.stage !== stage) return play(stage);
  const context = sharedContext(), old = playing, heard = hearStep(stage);
  const soon = context.currentTime + 0.005;
  const place = old.from + (soon - old.started) * RATE;
  const rise = nextRise(old.heard, place, 0.03 * RATE);
  const at = rise < 0 ? soon : soon + (rise - place) / RATE;
  // The first moments of a sound are still settling, so join it a little way in
  const settled = Math.min(0.1 * RATE, heard.length / 4);
  const joined = nextRise(heard, settled), from = joined < 0 ? settled : joined;
  const { node, gain } = source(context, heard);
  const across = 0.004;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(VOLUME, at + across);
  old.gain.gain.setValueAtTime(VOLUME, at);
  old.gain.gain.linearRampToValueAtTime(0, at + across);
  old.node.onended = null;
  old.node.stop(at + across);
  node.onended = stop;
  node.start(at, from / RATE);
  playing = { node, gain, started: at, from, stage, heard };
}

function play(stage: Heard) {
  stop();
  const heard = typeof stage === 'number' ? hearStep(stage) : early[stage];
  if (!heard.length) return;
  takeTurn(stop);
  const context = sharedContext();
  const { node, gain } = source(context, heard);
  node.onended = stop;
  node.start();
  playing = { node, gain, started: context.currentTime, from: 0, stage, heard };
  $(`play-${stage}`).textContent = 'Stop';
  requestAnimationFrame(tick);
}

function tick() {
  if (!playing) return;
  if (typeof playing.stage === 'number') drawStep(playing.stage); else drawChain();
  requestAnimationFrame(tick);
}

// ---- drawing

let stagePeaks: Record<Stage, Peaks> = { before: [], even: [], after: [] };
const chained = () => !$('chain').hidden && !tab;
function measure() {
  if (!chained()) return;
  const wave = (stage: Stage) => measurePeaks(stage === 'after' ? audio : early[stage], canvas(stage).clientWidth);
  stagePeaks = { before: wave('before'), even: wave('even'), after: wave('after') };
}

/** The stages of a voice. The last of them is the sound in the player. */
function drawChain() {
  if (!chained()) return;
  for (const stage of stageIds) drawPeaks(canvas(stage), stagePeaks[stage], stage === 'after' ? player?.progress : playing?.stage === stage ? position() / playing.heard.length : -1);
  $('play-after').textContent = player?.playing ? 'Pause' : STAGES.after;
}

function drawBars(c: HTMLCanvasElement, values: number[], fromMiddle: boolean) {
  const { g, w, h } = surface(c);
  const step = w / values.length;
  g.fillStyle = '#78dc00';
  values.forEach((v, i) => {
    const y = h - (v / 255) * h;
    const base = fromMiddle ? h / 2 : h;
    g.fillRect(i * step, Math.min(y, base), Math.max(1, step - 1), Math.max(2, Math.abs(base - y)));
  });
}

function drawEditors() {
  if (params.wave) drawBars(canvas('wave'), list('wave'), true);
  if (params.pattern) drawBars(canvas('pattern'), list('pattern'), false);
}

// ---- the explanation

interface Shown { step: Step; canvas: HTMLCanvasElement; stream?: DacStream; before?: DacStream; audio?: Float32Array<ArrayBuffer>; peaks?: Peaks; wide?: number; full?: number }
let shown: Shown[] = [];
let explained = '';
const CAPTIONS = { close: 'A close look at the first few moments', loudest: 'A close look at the loudest moment', pitch: 'Pitch from start to end, high at the top', whole: 'The whole step, from start to end' };

/** Work a step out the first time it is needed. Some last half a minute, so none are made until they are close to the screen. */
function hearStep(i: number) {
  const s = shown[i];
  s.stream ??= s.step.render(longest() * game.clock, game.clock);
  if (!s.audio) {
    // Where steps are compared, they share one volume, so that smaller pushes really are quieter
    const { dial, before } = s.step;
    const compare = before ? [before] : dial ? [dial.at(dial.min).render, dial.at(dial.max).render] : [];
    s.full ??= compare.reduce((most, render) => Math.max(most, peakOf(render(game.clock, game.clock), game.clock, RATE)), 0);
    s.audio = streamToAudio(s.stream, game.clock, RATE, s.full);
  }
  return s.audio;
}

function drawStep(i: number) {
  const s = shown[i];
  if (!s?.canvas.clientWidth) return;
  const heard = hearStep(i);
  const done = playing?.stage === i ? position() / playing.heard.length : -1;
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
    frame = requestAnimationFrame(function move() {
      const s = shown[i];
      if (!s || !row.isConnected) return;
      // Let one hand-over finish before the next
      if (playing && playing.started + 0.004 > playing.node.context.currentTime) { frame = requestAnimationFrame(move); return; }
      Object.assign(s, { step: { ...s.step, ...show() }, stream: undefined, audio: undefined, wide: undefined });
      if ($<HTMLInputElement>('auto').checked) handOver(i); else { stop(); drawStep(i); }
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
  const keep = now === triedAs;
  const { steps, tries } = sound.engine.explain(params, game.clock);
  const place = $('tries').getBoundingClientRect().top;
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

  // While something is being tried, its row stays as it is, and where it is on the screen
  if (keep) return void scrollBy({ top: $('tries').getBoundingClientRect().top - place, behavior: 'instant' });
  $('tries').hidden = !tries.length;
  base = structuredClone(params);
  trying = undefined;
  triedAs = '';
  for (const row of tryRows) row.player.pause();
  tryRows = tries.map(tryRow);
  $('try-list').replaceChildren(...tryRows.map((r) => r.li));
  untouched = audio;
  drawTries();
  tryRows.forEach(rest);
}

// ---- things to try

interface Trying {
  li: HTMLElement; player: Player; back: HTMLButtonElement;
  /** Put the row's sliders where these settings have them. */
  sync(p: Params): void;
}
let tryRows: Trying[] = [];
let trying: Trying | undefined;
/** The settings that the tries start from, and the sound and settings that the latest one made. */
let base: Params = {};
let triedAs = '';

/** Use some settings everywhere, without moving the page under the visitor. */
async function attempt(row: Trying, next: Params, sounds: boolean) {
  if (trying && trying !== row) { const old = trying; trying = undefined; old.sync(base); rest(old); }
  trying = row;
  row.player.pause();
  const place = row.li.getBoundingClientRect().top;
  player!.reset();
  params = next;
  triedAs = sound.name + JSON.stringify(params);
  if (tab) view(0); else update();
  row.sync(params);
  scrollBy({ top: row.li.getBoundingClientRect().top - place, behavior: 'instant' });
  if (!(await ready) || trying !== row) return;
  const changed = JSON.stringify(params) !== JSON.stringify(base);
  row.back.disabled = !changed;
  row.player.load(audio);
  if (sounds) row.player.play();
}

/** Show a row that is not being tried, with the sound as it was. */
let untouched: Float32Array<ArrayBuffer> = new Float32Array(0);
function rest(row: Trying) {
  row.back.disabled = true;
  row.player.load(untouched);
}

function tryRow({ text, set }: Try): Trying {
  const li = document.createElement('li');
  li.innerHTML = `<div><p></p><div class="try-sliders"></div><div class="try-buttons"><button>Show me</button><button disabled>Put it back</button></div></div>
    <div class="try-player"></div>`;
  li.querySelector('p')!.textContent = text;
  const [showMe, back] = li.querySelectorAll('button');
  const wanted = Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined)) as Params;
  const auto = () => $<HTMLInputElement>('auto').checked;

  const controls = sound.engine.sliders.filter((s) => s.key in wanted).map((s) => {
    const label = document.createElement('label');
    label.className = s.toggle ? 'dial toggle' : 'dial';
    label.innerHTML = s.toggle ? '<input type="checkbox"><span></span>' : `<span></span> <output></output><input type="range" min="${s.min}" max="${s.max}">`;
    label.querySelector('span')!.textContent = s.label;
    const input = label.querySelector('input')!, output = label.querySelector('output');
    const put = (value: number) => {
      if (s.toggle) input.checked = value === 1; else input.value = String(value);
      if (output) output.textContent = s.format ? s.format(Number(input.value)) : input.value;
    };
    input.oninput = () => { if (!s.toggle) put(input.valueAsNumber); };
    input.onchange = () => {
      const now = structuredClone(trying === row ? params : base);
      now[s.key] = s.toggle ? Number(input.checked) : input.valueAsNumber;
      void attempt(row, now, auto());
    };
    li.querySelector('.try-sliders')!.append(label);
    return { key: s.key, put };
  });
  // A list of waits has no slider, so show it as bars
  const bars = wanted.pattern === undefined ? undefined : document.createElement('canvas');
  if (bars) {
    bars.className = 'waits';
    bars.setAttribute('role', 'img');
    bars.setAttribute('aria-label', 'The list of waits, from first to last');
    li.querySelector('.try-sliders')!.append(bars);
  }

  const row: Trying = {
    li, player: createPlayer(li.querySelector<HTMLElement>('.try-player')!, { small: true, label: 'Waveform of this experiment' }), back,
    sync(p) {
      for (const { key, put } of controls) put((p[key] as number | undefined) ?? 0);
      if (bars?.clientWidth && p.pattern) drawBars(bars, p.pattern as number[], false);
    },
  };
  let moving = 0;
  showMe.onclick = () => {
    cancelAnimationFrame(moving);
    const next = { ...structuredClone(base), ...structuredClone(wanted) };
    const from = trying === row ? params : base;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !controls.length) return void attempt(row, next, true);
    // Slide the sliders over, so that you can see what changed
    const start = performance.now();
    moving = requestAnimationFrame(function step(now) {
      if (!li.isConnected) return;
      const done = Math.min(1, Math.max(0, now - start) / 450), eased = 1 - (1 - done) ** 3;
      for (const { key, put } of controls) {
        const a = (from[key] as number | undefined) ?? 0, b = next[key] as number;
        put(Math.round(a + (b - a) * eased));
      }
      if (done < 1) moving = requestAnimationFrame(step); else void attempt(row, next, true);
    });
  };
  back.onclick = () => { cancelAnimationFrame(moving); void attempt(row, structuredClone(base), true); };
  return row;
}

/** Put the sliders of every row where they belong. */
const drawTries = () => { for (const row of tryRows) row.sync(row === trying ? params : base); };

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
  hush();
  audio = streamToAudio(stream, game.clock, RATE);
  measure();
  player!.load(audio);
  player!.say(stream.truncated ? `Cut off at ${longest()} seconds` : '');
  $<HTMLButtonElement>('reset').disabled = original;
}

const loaded = new Set<Sound>();
/** Fetch a sound's recording, then show it if it is still the one chosen. */
async function load(wanted: Sound): Promise<boolean> {
  hush();
  audio = new Float32Array(0);
  early.before = early.even = audio;
  measure();
  player!.load(audio);
  player!.say('Loading the recording');
  try {
    await wanted.engine.recording!.load();
  } catch {
    if (wanted === sound) player!.say('The recording did not load. Try again?');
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
  if ((await latest) && latest === ready && $<HTMLInputElement>('auto').checked) player!.play();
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
  hush();
  player!.reset();
  // The old sound's prompts would not fit the new one
  trying = undefined;
  tryRows = [];
  $('try-list').replaceChildren();
  explained = '';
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
    b.onclick = async () => { history.replaceState(null, '', `#${s.slug}`); select(s); if (await ready) player!.play(); };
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
const togglePlay = async (stage: Heard) => { const again = playing?.stage === stage; stop(); if (!again && (await ready)) play(stage); };
player = createPlayer($('player'), { ready: () => ready, moved: drawChain });
for (const stage of stageIds) for (const id of [stage, `play-${stage}`]) $(id).onclick = () => (stage === 'after' ? player!.toggle() : togglePlay(stage));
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
new ResizeObserver(() => { measure(); drawChain(); if (!tab) drawEditors(); shown.forEach((s, i) => { if (s.stream) drawStep(i); }); drawTries(); }).observe(document.body);
/** The address can name a sound, as in /stargate/#mutant-shot. */
const fromAddress = () => game.sounds.find((s) => s.slug === location.hash.slice(1)) ?? game.sounds[0];
window.addEventListener('hashchange', () => select(fromAddress()));
select(fromAddress());
