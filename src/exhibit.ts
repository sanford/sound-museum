import { fillSlot, renderSlot, slotCycles, slotSeconds } from './engines/slot.ts';
import type { DacStream } from './engines/types.ts';
import { exhibits } from './exhibits/index.ts';
import { WAVES } from './exhibits/stargate-data.ts';
import type { Params, Sound } from './exhibits/types.ts';
import { run } from './recipes/client.ts';
import { newIssue } from './lib/github.ts';
import { WORDS, type RecipeSlider } from './recipes/runtime.ts';
import { encodeWav, loopPoints, nextRise, peakOf, streamToAudio } from './lib/audio.ts';
import { rough, seconds, times, type Dial, type Step, type Try } from './analysis/kit.ts';
import { pitchedShare, tooQuick, trackPitch, type Heard as Pitch } from './lib/pitch.ts';
import { drawClose, drawMap, drawPeaks, drawPitch, drawPitchLine, measurePeaks, surface, type Peaks } from './lib/scope.ts';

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
/** `from` is the sample at which it was at time `started`. */
let playing: { node: AudioBufferSourceNode; started: number; from: number; speed: number; stage: Heard; length: number; gain: GainNode; heard: Float32Array; until?: number; loop?: [from: number, to: number] } | undefined;
const position = () => {
  if (!playing || !context) return -1;
  const at = playing.from + (context.currentTime - playing.started) * RATE * playing.speed;
  if (!playing.loop) return at;
  const [from, to] = playing.loop;
  return from + ((at - from) % (to - from));
};
/** The part of the sound on show, in samples, when zoomed in. */
let look: { from: number; to: number } | undefined;
/** Where the view was when playing began. It drifts along with the sound, and goes back when the sound ends by itself. */
let home: typeof look;
let following = false;
let speed = 1;

/** A voice passes through three stages. The last is the finished sound, which every other kind of sound has too. */
const STAGES = { before: 'Play the Source Recording', even: 'Play the Evened-Out Voice', after: 'Play the Chip' };
type Stage = keyof typeof STAGES;
const stageIds = Object.keys(STAGES) as Stage[];
/** Something that can be heard: a stage, or a step of the explanation by its number. */
type Heard = Stage | number;
const early: Record<'before' | 'even', Float32Array<ArrayBuffer>> = { before: new Float32Array(0), even: new Float32Array(0) };

// ---- playback

const playName = () => (look && !$<HTMLInputElement>('full').checked ? 'Play this part' : 'Play');

function stop() {
  if (!playing) return;
  playing.node.onended = null;
  // Fade out over a few thousandths of a second, because stopping dead in the middle of a wave makes a click
  const now = context!.currentTime;
  playing.gain.gain.cancelScheduledValues(now);
  playing.gain.gain.setTargetAtTime(0, now, 0.002);
  playing.node.stop(now + 0.02);
  const { stage } = playing;
  playing = undefined;
  $('play').textContent = playName();
  $(`play-${stage}`).textContent = typeof stage === 'number' ? `Play step ${stage + 1}` : STAGES[stage];
  if (typeof stage === 'number') drawStep(stage); else drawScope();
}

const VOLUME = 0.4;
function source(on: AudioContext, heard: Float32Array<ArrayBuffer>) {
  const buffer = on.createBuffer(1, heard.length, RATE);
  buffer.copyToChannel(heard, 0);
  const node = on.createBufferSource();
  const gain = on.createGain();
  gain.gain.value = VOLUME;
  node.buffer = buffer;
  node.connect(gain).connect(on.destination);
  return { node, gain };
}

/** Swap the step that is playing for its new version without a click: both cross zero on the way up as one hands over to the other. */
function handOver(stage: number) {
  if (playing?.stage !== stage || !context) return play(stage);
  const old = playing, heard = hearStep(stage);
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
  playing = { node, started: at, from, speed: 1, stage, length: heard.length, gain, heard };
}

/** Fade in and out over the first and last moments of a part, because cutting into the middle of a wave makes a click. */
function softenEnds() {
  if (!playing?.until || !context) return;
  const { gain, until, loop } = playing, now = context.currentTime;
  if (loop) {
    if (playing.started !== now) return;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(VOLUME, now + 0.002);
    return;
  }
  const left = (until - position()) / (RATE * playing.speed), edge = Math.min(0.002, left / 8);
  if (left <= 0) return;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(playing.started === now && playing.from ? 0 : VOLUME, now);
  gain.gain.linearRampToValueAtTime(VOLUME, now + edge);
  gain.gain.setValueAtTime(VOLUME, now + left - edge);
  gain.gain.linearRampToValueAtTime(0, now + left);
}

function play(stage: Heard = 'after') {
  stop();
  const heard = typeof stage === 'number' ? hearStep(stage) : stage === 'after' ? audio : early[stage];
  if (!heard.length) return;
  context ??= new AudioContext();
  void context.resume();
  const { node, gain } = source(context, heard);
  // Zoomed in, only the part on show plays, unless the visitor asks for all of it. Only the finished sound can be slowed down.
  const main = stage === 'after';
  const part = main && !$<HTMLInputElement>('full').checked ? look : undefined;
  const loop = part && looping() ? loopPoints(audio, part.from, part.to) : undefined;
  const from = loop?.[0] ?? part?.from ?? 0;
  home = look && { ...look };
  following = main && !part;
  // Follow the full wave from its start, if the view is wide enough to follow at this speed
  if (following && look && canFollow(look.to - look.from, speed)) { look = { from: 0, to: look.to - look.from }; measureLook(); }
  node.playbackRate.value = main ? speed : 1;
  node.onended = () => { if (main && following) look = home; stop(); if (main) lookChanged(); };
  if (loop) {
    node.loop = true;
    node.loopStart = loop[0] / RATE;
    node.loopEnd = loop[1] / RATE;
    node.start(0, from / RATE);
  } else if (part) node.start(0, from / RATE, (part.to - part.from) / RATE); else node.start();
  playing = { node, started: context.currentTime, from, until: part?.to, loop, speed: main ? speed : 1, stage, length: heard.length, gain, heard };
  softenEnds();
  if (stage === 'after') $('play').textContent = 'Stop';
  $(`play-${stage}`).textContent = 'Stop';
  requestAnimationFrame(tick);
}

function tick() {
  if (!playing) return;
  if (typeof playing.stage === 'number') drawStep(playing.stage); else { drift(); drawScope(); }
  requestAnimationFrame(tick);
}

// ---- looking closer

const LEAST = 0.002 * RATE;
function measureLook() { peaks = measurePeaks(audio, canvas('scope').clientWidth, look?.from, look?.to); }

/** Keep the marker in the middle once it gets there, unless it would rush by too fast to see. */
const looping = () => !!look && $<HTMLInputElement>('loop').checked && !$<HTMLInputElement>('full').checked;
let relooping = 0;
/** Keep a loop on the part on show while the visitor zooms or drags. */
function loopSoon() {
  if (!playing?.loop || relooping) return;
  relooping = window.setTimeout(() => { relooping = 0; if (playing?.loop) play(); }, 60);
}

function canFollow(span: number, speed: number) { return span / (RATE * speed) >= 0.4; }
function drift() {
  if (!look || !following || !playing || playing.stage !== 'after') return;
  const span = look.to - look.from;
  const from = Math.min(position() - span / 2, audio.length - span);
  if (from <= look.from || !canFollow(span, playing.speed)) return;
  look = { from, to: from + span };
  measureLook();
}

/** Show part of the sound. Anything as long as the sound shows all of it. */
function frameOn(from: number, span: number) {
  span = Math.max(Math.min(LEAST, audio.length), span);
  from = Math.max(0, Math.min(from, audio.length - span));
  look = span < audio.length ? { from, to: from + span } : undefined;
  lookChanged();
}

/** Zoom by a factor, keeping the point `at`, from 0 to 1 across the view, where it is. */
function zoom(factor: number, at = 0.5) {
  const { from, to } = look ?? { from: 0, to: audio.length };
  const span = Math.max(Math.min(LEAST, audio.length), Math.min(audio.length, (to - from) * factor));
  frameOn(from + (to - from - span) * at, span);
}

let zooming = 0;
/** The zoom buttons glide, so that you can see where you are going. */
function glide(factor: number) {
  cancelAnimationFrame(zooming);
  following = false;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return zoom(factor);
  const start = performance.now();
  let done = 0;
  const step = (now: number) => {
    const next = Math.min(1, Math.max(0, now - start) / 220);
    zoom(factor ** (next - done));
    done = next;
    if (done < 1) zooming = requestAnimationFrame(step);
  };
  zooming = requestAnimationFrame(step);
}

function lookChanged() {
  measureLook();
  drawScope();
  const s = (look ? look.to - look.from : audio.length) / RATE;
  $<HTMLButtonElement>('zoom-out').disabled = !look;
  $<HTMLButtonElement>('zoom-in').disabled = s * RATE <= LEAST;
  if (!playing) $('play').textContent = playName();
  const slider = $<HTMLInputElement>('zoom'), most = audio.length / Math.min(LEAST, audio.length || 1);
  slider.value = String(most > 1 ? Math.round((1000 * Math.log(audio.length / (s * RATE))) / Math.log(most)) : 0);
  slider.setAttribute('aria-valuetext', look ? `${across(s)} across` : 'The whole sound');
  $<HTMLInputElement>('full').disabled = !look;
  $('loop-label').style.visibility = look ? 'visible' : 'hidden';
  $<HTMLInputElement>('loop').disabled = $<HTMLInputElement>('full').checked;
  loopSoon();
  noteLook();
  trackSoon();
}

const across = (s: number) => (s < 0.0995 ? `${s * 1000 < 9.95 ? Number((s * 1000).toFixed(1)) : Math.round(s * 1000)} thousandths of a second` : seconds(s));

/** Say how much is on show, and what the pitch line can and can’t tell you. */
function noteLook() {
  const s = (look ? look.to - look.from : audio.length) / RATE;
  const width = look ? `${across(s)} across` : '';
  const on = $<HTMLInputElement>('pitch').checked && track.audio === audio;
  const noted = !on ? '' : !track.steady ? 'No pitch to draw. This wave never settles into a repeat long enough to make a note.' : tooQuick(track.shown.filter((p) => !look || (p.at >= look.from && p.at <= look.to))) ? 'The pitch moves too quickly to follow from here. Zoom in to see it.' : 'Each dot is the pitch at that moment.';
  let round = '';
  if (look && looping()) {
    const [from, to] = loopPoints(audio, look.from, look.to);
    const rate = (RATE * speed) / (to - from);
    if (rate >= 25) round = `On repeat, this part comes around ${rough(rate)} times a second, which makes a note of its own`;
  }
  $('look-note').textContent = [width && width[0].toUpperCase() + width.slice(1), round, noted].filter(Boolean).join('. ');
}

/** The pitch of the sound on show. It takes a moment to work out, so it waits until the view has settled. */
const track: { audio?: Float32Array; steady: boolean; whole: Pitch[]; shown: Pitch[]; range: [number, number]; view: string } = { steady: false, whole: [], shown: [], range: [50, 5000], view: '' };
let tracking = 0;
function trackSoon() {
  clearTimeout(tracking);
  if ($<HTMLInputElement>('pitch').checked) tracking = window.setTimeout(findPitch, 120);
}
function findPitch() {
  const moments = 500;
  if (track.audio !== audio) {
    const whole = trackPitch(audio, RATE, 0, audio.length, moments);
    const sorted = whole.map((p) => p.hz).sort((a, b) => a - b);
    // Leave a few stray points out of the scale
    const range: [number, number] = [sorted[Math.floor(sorted.length * 0.02)] ?? 50, sorted[Math.floor(sorted.length * 0.98)] ?? 5000];
    Object.assign(track, { audio, whole, shown: whole, range, view: '', steady: pitchedShare(audio, whole, moments) >= 0.12 });
    lookChanged();
  }
  const view = look ? `${look.from} ${look.to}` : '';
  if (view === track.view || (playing && following)) return;
  track.view = view;
  track.shown = look ? [...trackPitch(audio, RATE, look.from, look.to, moments), ...track.whole.filter((p) => p.at < look!.from || p.at > look!.to)] : track.whole;
  drawScope();
  noteLook();
}

/** Go back to the whole sound at full speed. */
function lookAway() {
  look = home = undefined;
  speed = 1;
  $<HTMLSelectElement>('speed').value = '1';
  $<HTMLInputElement>('loop').checked = false;
}

function setUpLook() {
  const scope = canvas('scope');
  const speeds = $<HTMLSelectElement>('speed');
  for (const [part, name] of [[1, 'Full'], [2, '1/2'], [4, '1/4'], [10, '1/10'], [30, '1/30'], [100, '1/100']] as const) speeds.add(new Option(name, String(part)));
  speeds.onchange = () => {
    speed = 1 / Number(speeds.value);
    noteLook();
    if (playing?.stage !== 'after' || !context) return;
    Object.assign(playing, { from: position(), started: context.currentTime, speed });
    playing.node.playbackRate.value = speed;
    softenEnds();
  };
  $('zoom-in').onclick = () => glide(1 / 3);
  $('zoom-out').onclick = () => glide(3);
  $('zoom').oninput = () => {
    following = false;
    cancelAnimationFrame(zooming);
    const { from, to } = look ?? { from: 0, to: audio.length };
    const least = Math.min(LEAST, audio.length);
    // Every step of the slider zooms by the same factor
    zoom((audio.length * (least / audio.length) ** (Number($<HTMLInputElement>('zoom').value) / 1000)) / (to - from));
  };
  $('full').onchange = $('loop').onchange = () => {
    const again = playing?.stage === 'after';
    if (again) play();
    lookChanged();
  };
  $('pitch').onchange = lookChanged;

  const span = () => (look ? look.to - look.from : audio.length);
  const slide = (samples: number) => { if (look) { following = false; frameOn(look.from + samples, span()); } };
  scope.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const act = { '+': () => glide(1 / 3), '=': () => glide(1 / 3), '-': () => glide(3), 0: () => frameOn(0, audio.length), ArrowLeft: () => slide(-span() / 5), ArrowRight: () => slide(span() / 5), Home: () => frameOn(0, span()), End: () => frameOn(audio.length, span()), Enter: () => void togglePlay(), ' ': () => void togglePlay() }[e.key];
    if (act) { e.preventDefault(); act(); }
  };
  scope.addEventListener('wheel', (e) => {
    const box = scope.getBoundingClientRect();
    if (e.ctrlKey) { e.preventDefault(); following = false; zoom(Math.exp(e.deltaY * 0.01), (e.clientX - box.left) / box.width); }
    else if (look && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); slide((e.deltaX / box.width) * span()); }
  }, { passive: false });

  // One finger or the mouse drags the wave along. Two fingers zoom. A tap or click still plays.
  const down = new Map<number, number>();
  let moved = 0;
  scope.onpointerdown = (e) => { if (!down.size) moved = 0; down.set(e.pointerId, e.clientX); };
  scope.onpointermove = (e) => {
    const was = down.get(e.pointerId);
    if (was === undefined) return;
    const box = scope.getBoundingClientRect();
    const other = [...down].find(([id]) => id !== e.pointerId)?.[1];
    moved += Math.abs(e.clientX - was);
    if (moved > 5) scope.setPointerCapture(e.pointerId);
    if (other !== undefined) {
      following = false;
      const before = Math.max(20, Math.abs(was - other)), after = Math.max(20, Math.abs(e.clientX - other));
      zoom(before / after, ((e.clientX + other) / 2 - box.left) / box.width);
    } else if (moved > 5) slide(((was - e.clientX) / box.width) * span());
    down.set(e.pointerId, e.clientX);
  };
  scope.onpointerup = scope.onpointercancel = (e) => { down.delete(e.pointerId); };
  scope.onclick = () => { if (moved <= 5) void togglePlay(); };
}

// ---- drawing

let peaks: Peaks = [];
let stagePeaks: Record<Stage, Peaks> = { before: [], even: [], after: [] };
function measure() {
  if (look) {
    const span = Math.min(look.to - look.from, audio.length), from = Math.max(0, Math.min(look.from, audio.length - span));
    look = span < audio.length ? { from, to: from + span } : undefined;
  }
  measureLook();
  if (!$('chain').hidden && !tab) {
    const wave = (stage: Stage) => measurePeaks(stage === 'after' ? audio : early[stage], canvas(stage).clientWidth);
    stagePeaks = { before: wave('before'), even: wave('even'), after: wave('after') };
  }
}

function drawScope() {
  const at = (stage: Stage) => (playing?.stage === stage ? position() / playing.length : -1);
  const { from, to } = look ?? { from: 0, to: audio.length };
  const line = $<HTMLInputElement>('pitch').checked && track.audio === audio && track.steady;
  drawPeaks(canvas('scope'), peaks, playing?.stage === 'after' ? (position() - from) / (to - from) : -1, !!line);
  if (line) drawPitchLine(canvas('scope'), track.shown.map(({ at, hz }) => ({ x: (at - from) / (to - from), hz })), track.range);
  if (look) drawMap(canvas('scope'), from / audio.length, to / audio.length);
  if (trying) drawTry(trying);
  if (!$('chain').hidden && !tab) for (const stage of stageIds) drawPeaks(canvas(stage), stagePeaks[stage], at(stage));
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
  const done = playing?.stage === i ? position() / playing.length : -1;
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
      if (playing && context && playing.started + 0.004 > context.currentTime) { frame = requestAnimationFrame(move); return; }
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
  tryRows = tries.map(tryRow);
  $('try-list').replaceChildren(...tryRows.map((r) => r.li));
  untouched = audio;
  drawTries();
}

// ---- things to try

interface Trying {
  li: HTMLElement; canvas: HTMLCanvasElement; caption: HTMLElement; play: HTMLButtonElement; back: HTMLButtonElement;
  /** Put the row's sliders where these settings have them. */
  sync(p: Params): void;
}
let tryRows: Trying[] = [];
let trying: Trying | undefined;
/** The settings that the tries start from, and the sound and settings that the latest one made. */
let base: Params = {};
let triedAs = '';

/** The sound being tried is the one at the top of the page, so the row draws the same wave and marker. */
function drawTry(row: Trying) {
  if (!row.canvas.clientWidth) return;
  drawPeaks(row.canvas, measurePeaks(audio, row.canvas.clientWidth), playing?.stage === 'after' ? position() / playing.length : -1);
  row.play.textContent = playing?.stage === 'after' ? 'Stop' : 'Play';
}

/** Use some settings everywhere, without moving the page under the visitor. */
async function attempt(row: Trying, next: Params, sounds: boolean) {
  if (trying && trying !== row) { const old = trying; trying = undefined; old.sync(base); rest(old); }
  trying = row;
  const place = row.li.getBoundingClientRect().top;
  lookAway();
  params = next;
  triedAs = sound.name + JSON.stringify(params);
  if (tab) view(0); else update();
  row.sync(params);
  scrollBy({ top: row.li.getBoundingClientRect().top - place, behavior: 'instant' });
  if (!(await ready) || trying !== row) return;
  const changed = JSON.stringify(params) !== JSON.stringify(base);
  row.play.hidden = false;
  row.back.disabled = !changed;
  row.caption.textContent = `${(audio.length / RATE).toFixed(2)} seconds${changed ? '' : ', unchanged'}`;
  drawTry(row);
  if (sounds) play();
}

/** Show a row that is not being tried, with the sound as it was. */
let untouched: Float32Array<ArrayBuffer> = new Float32Array(0);
function rest(row: Trying) {
  row.play.hidden = true;
  row.back.disabled = true;
  row.caption.textContent = `${(untouched.length / RATE).toFixed(2)} seconds, unchanged`;
  if (row.canvas.clientWidth) drawPeaks(row.canvas, measurePeaks(untouched, row.canvas.clientWidth));
}

function tryRow({ text, set }: Try): Trying {
  const li = document.createElement('li');
  li.innerHTML = `<div><p></p><div class="try-sliders"></div><div class="try-buttons"><button>Show me</button><button hidden>Play</button><button disabled>Put it back</button></div></div>
    <figure><canvas role="img" aria-label="Waveform of the whole sound"></canvas><figcaption></figcaption></figure>`;
  li.querySelector('p')!.textContent = text;
  const [showMe, playIt, back] = li.querySelectorAll('button');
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
    li, canvas: li.querySelector('figure canvas')!, caption: li.querySelector('figcaption')!, play: playIt, back,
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
  playIt.onclick = () => void togglePlay();
  row.canvas.onclick = () => (trying === row ? playIt : showMe).click();
  return row;
}

/** Draw the rows that are not being tried. */
function drawTries() {
  for (const row of tryRows) if (row !== trying) { row.sync(base); rest(row); } else { row.sync(params); drawTry(row); }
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
  lookChanged();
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
  lookChanged();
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
  lookAway();
  // The old sound's prompts would not fit the new one
  trying = undefined;
  tryRows = [];
  $('try-list').replaceChildren();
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
setUpLook();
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
new ResizeObserver(() => { measure(); drawScope(); if (!tab) drawEditors(); shown.forEach((s, i) => { if (s.stream) drawStep(i); }); drawTries(); }).observe(document.body);
/** The address can name a sound, as in /stargate/#mutant-shot. */
const fromAddress = () => game.sounds.find((s) => s.slug === location.hash.slice(1)) ?? game.sounds[0];
window.addEventListener('hashchange', () => select(fromAddress()));
select(fromAddress());
