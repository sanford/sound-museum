import { renderSlot, slotSeconds } from './engines/slot.ts';
import { stargate, type Params, type Sound } from './exhibits/stargate.ts';
import { WAVES } from './exhibits/stargate-data.ts';
import { encodeWav, streamToAudio } from './lib/audio.ts';

const RATE = 48000;
const MAX_SECONDS = 30;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = (id: string) => $<HTMLCanvasElement>(id);

const WAVE_NAMES: Record<keyof typeof WAVES, string> = {
  sine72: 'Sine, 72 samples', sine16: 'Sine, 16 samples', sine8: 'Sine, 8 samples', soft16: 'Soft sine, 16 samples',
  bright16: 'Bright, 16 samples', square16: 'Square, 16 samples', step8: 'Steps, 8 samples',
};

let sound: Sound = stargate.sounds[0];
let params: Params = structuredClone(sound.params);
const list = (key: 'wave' | 'pattern') => (params[key] as number[] | undefined) ?? [];
let audio: Float32Array<ArrayBuffer> = new Float32Array(1);
let truncated = false;
let context: AudioContext | undefined;
let playing: { node: AudioBufferSourceNode; started: number } | undefined;

// ---- playback

function stop() {
  if (!playing) return;
  playing.node.onended = null;
  playing.node.stop();
  playing = undefined;
  $('play').textContent = 'Play';
  drawScope();
}

function play() {
  stop();
  context ??= new AudioContext();
  void context.resume();
  const buffer = context.createBuffer(1, audio.length, RATE);
  buffer.copyToChannel(audio, 0);
  const node = context.createBufferSource();
  const gain = context.createGain();
  gain.gain.value = 0.4;
  node.buffer = buffer;
  node.connect(gain).connect(context.destination);
  node.onended = stop;
  node.start();
  playing = { node, started: context.currentTime };
  $('play').textContent = 'Stop';
  requestAnimationFrame(tick);
}

function tick() {
  if (!playing) return;
  drawScope();
  requestAnimationFrame(tick);
}

// ---- drawing

function surface(c: HTMLCanvasElement) {
  const scale = window.devicePixelRatio || 1;
  const w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * scale) || c.height !== Math.round(h * scale)) {
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
  }
  const g = c.getContext('2d')!;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}

let peaks: [number, number][] = [];
function measurePeaks() {
  const w = Math.max(1, canvas('scope').clientWidth);
  peaks = Array.from({ length: w }, (_, x) => {
    let lo = 1, hi = -1;
    const to = Math.max(Math.floor((x * audio.length) / w) + 1, Math.floor(((x + 1) * audio.length) / w));
    for (let i = Math.floor((x * audio.length) / w); i < to && i < audio.length; i++) {
      lo = Math.min(lo, audio[i]);
      hi = Math.max(hi, audio[i]);
    }
    return lo > hi ? [0, 0] : [lo, hi];
  });
}

function drawScope() {
  const { g, w, h } = surface(canvas('scope'));
  const at = playing && context ? ((context.currentTime - playing.started) * RATE / audio.length) * w : -1;
  peaks.forEach(([lo, hi], x) => {
    g.fillStyle = x <= at ? '#ff5000' : '#78dc00';
    g.fillRect(x, (h / 2) * (1 - hi), 1, Math.max(1, ((hi - lo) * h) / 2));
  });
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

/** Re-render the sound and refresh the page to match `params`. */
function update() {
  stop();
  const stream = slotted()
    ? renderSlot(sound.engine, params, sound.slot!, stargate.clock)
    : sound.engine.render(params, MAX_SECONDS * stargate.clock, stargate.clock);
  truncated = stream.truncated;
  audio = streamToAudio(stream, stargate.clock, RATE);
  measurePeaks();
  drawScope();
  drawEditors();

  const original = JSON.stringify(params) === JSON.stringify(sound.params);
  $('status').textContent = `${(audio.length / RATE).toFixed(2)} seconds${truncated ? ` (cut off at ${MAX_SECONDS})` : ''}, ${original ? 'original settings' : 'modified'}`;
  $<HTMLButtonElement>('reset').disabled = original;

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
function changed() { if ($<HTMLInputElement>('auto').checked) play(); }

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

function select(next: Sound) {
  sound = next;
  params = structuredClone(next.params);
  $('wave-editor').hidden = !params.wave;
  $('pattern-editor').hidden = !params.pattern;
  $('slot-label').hidden = !sound.slot;
  if (sound.slot) {
    const { repeats } = sound.slot;
    $('slot-text').textContent = `Stop after the game’s time slot (${slotSeconds(sound.slot).toFixed(2)} s${repeats > 1 ? `, ${repeats} plays` : ''})`;
  }
  buildSliders();
  $('sound-name').textContent = next.name;
  $('note').textContent = next.note;
  document.querySelectorAll('#sounds button').forEach((b, i) => b.setAttribute('aria-current', String(stargate.sounds[i] === next)));
  update();
}

// ---- build the page

$('title').textContent = stargate.title;
$('credit').textContent = stargate.credit;
for (const s of stargate.sounds) {
  const b = document.createElement('button');
  b.textContent = s.name;
  b.onclick = () => { select(s); play(); };
  $('sounds').append(b);
}
const waves = $<HTMLSelectElement>('wave-preset');
for (const [value, name] of Object.entries(WAVE_NAMES)) waves.add(new Option(name, value));
const custom = new Option('Custom', 'custom');
custom.disabled = true;
waves.add(custom);
waves.onchange = () => { params.wave = [...WAVES[waves.value as keyof typeof WAVES]]; update(); changed(); };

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
$('play').onclick = () => (playing ? stop() : play());
$('reset').onclick = () => { params = structuredClone(sound.params); patternText.setCustomValidity(''); update(); changed(); };
$('download').onclick = () => {
  const url = URL.createObjectURL(new Blob([encodeWav(audio, RATE)], { type: 'audio/wav' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${stargate.title}-${sound.name}${$<HTMLButtonElement>('reset').disabled ? '' : '-tweaked'}${slotted() ? '-slot' : ''}.wav`.toLowerCase().replaceAll(' ', '-');
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
new ResizeObserver(() => { measurePeaks(); drawScope(); drawEditors(); }).observe(document.body);
select(sound);
