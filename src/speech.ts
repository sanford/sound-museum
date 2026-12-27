import { bitsPerSecond, encode, pack } from './engines/cvsd.ts';
import type { DacStream } from './engines/types.ts';
import { encodeWav, streamToAudio } from './lib/audio.ts';
import { drawPeaks, measurePeaks, surface, type Peaks } from './lib/scope.ts';
import { evenOut, prepare, resample, robotVoice } from './lib/voice.ts';
import { run } from './recipes/client.ts';
import { SPEECH_RECIPE } from './recipes/speech.ts';

const RATE = 48000;
const CLOCK = 3579545 / 4;
const MAX_SECONDS = 8;
/** How many bits the close-up shows. */
const CLOSE_UP = 96;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const codeBox = $<HTMLTextAreaElement>('code');

type Audio = Float32Array<ArrayBuffer>;
const VIEWS = ['before', 'even', 'after'] as const;
type View = (typeof VIEWS)[number];
const empty = () => ({ audio: new Float32Array(0) as Audio, peaks: [] as Peaks });
const views: Record<View, ReturnType<typeof empty>> = { before: empty(), even: empty(), after: empty() };
let bits = new Uint8Array(0);
let stream: DacStream | undefined;

// ---- playing

let context: AudioContext | undefined;
let playing: { view: View; node: AudioBufferSourceNode; started: number } | undefined;
/** Lines from the game, recorded for the museum. */
const LINES: [text: string, file: string][] = [
  ['Beware! I live!', 'beware-i-live'], ['I hunger!', 'i-hunger'], ['Run, coward!', 'run-coward'],
  ['Beware, coward!', 'beware-coward'], ['I am Sinistar!', 'i-am-sinistar'], ['Run! Run! Run!', 'run-run-run'],
];
const labels = { before: 'Play the Source Recording', even: 'Play the Evened-Out Voice', after: 'Play the Chip' };

function stop() {
  if (!playing) return;
  const { view, node } = playing;
  playing = undefined;
  node.onended = null;
  node.stop();
  $(`play-${view}`).textContent = labels[view];
  draw(view);
}

function play(view: View) {
  const again = playing?.view === view;
  stop();
  const { audio } = views[view];
  if (again || !audio.length) return;
  context ??= new AudioContext();
  void context.resume();
  const buffer = context.createBuffer(1, audio.length, RATE);
  buffer.copyToChannel(audio, 0);
  const node = context.createBufferSource();
  const gain = context.createGain();
  gain.gain.value = 0.5;
  node.buffer = buffer;
  node.connect(gain).connect(context.destination);
  node.onended = stop;
  node.start();
  playing = { view, node, started: context.currentTime };
  $(`play-${view}`).textContent = 'Stop';
  requestAnimationFrame(tick);
}

function tick() {
  if (!playing) return;
  draw(playing.view);
  requestAnimationFrame(tick);
}

// ---- drawing

function draw(view: View) {
  const { audio, peaks } = views[view];
  drawPeaks($<HTMLCanvasElement>(view), peaks, playing?.view === view && context ? ((context.currentTime - playing.started) * RATE) / audio.length : -1);
}

function setAudio(view: View, audio: Audio) {
  if (playing?.view === view) stop();
  views[view].audio = audio;
  views[view].peaks = measurePeaks(audio, $(view).clientWidth);
  draw(view);
}

/** A few bits, as arrows, with the wave they draw. */
function drawBits() {
  const { g, w, h } = surface($<HTMLCanvasElement>('bits'));
  if (!bits.length || !stream) return;
  const first = Math.round((Math.max(0, bits.length - CLOSE_UP) * $<HTMLInputElement>('where').valueAsNumber) / 1000);
  const step = w / CLOSE_UP;
  const wave = stream.values.slice(first, first + CLOSE_UP);
  const low = Math.min(...wave), range = Math.max(8, Math.max(...wave) - low);
  const y = (v: number) => (h - 34) * (1 - (v - low) / range) + 8;
  g.strokeStyle = '#78dc00';
  g.lineWidth = 2;
  g.beginPath();
  wave.forEach((v, i) => { g.lineTo(i * step, y(v)); g.lineTo((i + 1) * step, y(v)); });
  g.stroke();
  for (let i = 0; i < CLOSE_UP && first + i < bits.length; i++) {
    const up = !bits[first + i];
    g.fillStyle = up ? '#ff5000' : '#5d8cff';
    g.fillRect(i * step + 1, up ? h - 20 : h - 11, Math.max(1, step - 2), 9);
  }
}

// ---- the chip

async function decode(thenPlay = false) {
  const code = codeBox.value;
  $<HTMLButtonElement>('reset').disabled = code === SPEECH_RECIPE;
  const reply = await run({ code, clock: CLOCK, maxCycles: 4 * MAX_SECONDS * CLOCK, bits });
  if (!reply || code !== codeBox.value) return;
  if (reply.error !== undefined) {
    $('code-error').textContent = reply.line ? `Line ${reply.line}: ${reply.error}` : reply.error;
    return;
  }
  $('code-error').textContent = '';
  stream = reply.result.stream;
  setAudio('after', streamToAudio(stream, CLOCK, RATE));
  drawBits();
  if (thenPlay) play('after');
}

/** Squeeze a sound into bits, then decode them. */
async function use(sound: Audio, name: string, thenPlay = false) {
  const clip = sound.slice(0, MAX_SECONDS * RATE);
  if (!clip.length) { $('source').textContent = 'That recording is silent. Try again?'; return; }
  setAudio('before', clip.map((v) => v * 0.95));
  const even = evenOut(clip, RATE);
  setAudio('even', even.map((v) => v * 0.95));
  bits = encode(resample(even, RATE, bitsPerSecond(CLOCK)));
  $('source').textContent = name;
  const bytes = Math.ceil(bits.length / 8);
  $('size').textContent = `Orange bits go up and blue bits go down. ${(clip.length / RATE).toFixed(1)} seconds became ${bits.length.toLocaleString('en-US')} bits, or ${(bytes / 1024).toFixed(1)} KB. As a CD recording it would take ${((clip.length / RATE) * 88.2).toFixed(0)} KB.`;
  await decode(thenPlay);
}

async function useBlob(blob: Blob, name: string, thenPlay = true, trimmed = false) {
  try {
    const buffer = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer());
    const mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) buffer.getChannelData(c).forEach((v, i) => { mono[i] += v / buffer.numberOfChannels; });
    await use(trimmed ? mono : prepare(mono, RATE), name, thenPlay);
  } catch {
    $('source').textContent = 'This browser can’t read that file.';
  }
}

// ---- recording

let recorder: MediaRecorder | undefined;

/** Draw the voice as it comes in, from left to right across the time allowed. */
function watch(mic: MediaStream, current: MediaRecorder) {
  context ??= new AudioContext();
  void context.resume();
  const source = context.createMediaStreamSource(mic);
  const ear = context.createAnalyser();
  ear.fftSize = 2048;
  source.connect(ear);
  const heard = new Float32Array(ear.fftSize);
  const canvas = $<HTMLCanvasElement>('before');
  const loud = new Float32Array(Math.max(1, canvas.clientWidth));
  const started = performance.now();
  let loudest = 0.05; // quiet microphones still fill the display
  let last = 0;
  const frame = () => {
    if (current.state !== 'recording') { source.disconnect(); return; }
    const seconds = Math.min(MAX_SECONDS, (performance.now() - started) / 1000);
    ear.getFloatTimeDomainData(heard);
    const level = heard.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    loudest = Math.max(loudest, level);
    const x = Math.floor((seconds / MAX_SECONDS) * (loud.length - 1));
    loud.fill(level, last, x + 1);
    last = x + 1;
    const { g, h } = surface(canvas);
    g.fillStyle = '#ff5000';
    loud.subarray(0, last).forEach((v, i) => {
      const tall = Math.max(1, (v / loudest) * h * 0.9);
      g.fillRect(i, (h - tall) / 2, 1, tall);
    });
    g.fillStyle = '#fff';
    g.fillRect(x, 0, 2, h);
    $('source').textContent = seconds > 1.5 && loudest <= 0.05 ? 'We can’t hear anything yet. Is the right microphone on?' : 'Recording. Say something!';
    $('left').textContent = `${(MAX_SECONDS - seconds).toFixed(1)} s left`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function showRecording(on: boolean) {
  $('live').classList.toggle('recording', on);
  $('record').classList.toggle('recording', on);
  $('record').textContent = on ? 'Stop recording' : 'Record';
  $('before-title').textContent = on ? 'Listening' : 'The source recording';
  $('left').textContent = '';
  for (const b of document.querySelectorAll<HTMLButtonElement>('#choose,#lines button,#play-before,#play-even,#play-after')) b.disabled = on;
}

async function record() {
  if (recorder) { recorder.stop(); return; }
  stop();
  let mic: MediaStream;
  try {
    // Browsers normally clean up a voice for phone calls, which can duck the volume part-way through.
    mic = await navigator.mediaDevices.getUserMedia({ audio: { autoGainControl: false, noiseSuppression: false, echoCancellation: false } });
  } catch {
    $('source').textContent = 'The microphone is not available. Check the permission in your browser, or choose a file.';
    return;
  }
  const parts: Blob[] = [];
  const current = new MediaRecorder(mic);
  recorder = current;
  const limit = setTimeout(() => current.stop(), MAX_SECONDS * 1000);
  current.ondataavailable = (e) => parts.push(e.data);
  current.onstop = () => {
    clearTimeout(limit);
    mic.getTracks().forEach((t) => t.stop());
    recorder = undefined;
    showRecording(false);
    pick();
    void useBlob(new Blob(parts, { type: current.mimeType }), 'Your recording');
  };
  current.start();
  showRecording(true);
  watch(mic, current);
}

// ---- the page

function save(data: BlobPart, type: string, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Mark which ready-made line is loaded, if any. */
function pick(chosen?: HTMLButtonElement) {
  document.querySelectorAll('#lines button').forEach((b) => b.setAttribute('aria-pressed', String(b === chosen)));
}

async function useLine(button: HTMLButtonElement, name: string, thenPlay: boolean) {
  pick(button);
  const reply = await fetch(`${import.meta.env.BASE_URL}speech/${name}.mp3`).catch(() => undefined);
  if (button.getAttribute('aria-pressed') !== 'true') return; // another one was chosen meanwhile
  if (reply?.ok) await useBlob(await reply.blob(), '', thenPlay, true);
  else $('source').textContent = 'That line did not load. Try again?';
}

for (const [text, name] of [...LINES, ['Robot', '']]) {
  const b = document.createElement('button');
  b.textContent = name ? `${text}*` : text;
  if (name) b.setAttribute('aria-describedby', 'recreated');
  b.onclick = () => {
    if (name) { void useLine(b, name, true); return; }
    pick(b);
    void use(robotVoice(RATE), '', true);
  };
  $('lines').append(b);
}

const file = $<HTMLInputElement>('file');
$('record').onclick = () => void record();
$('choose').onclick = () => file.click();
file.onchange = () => { if (file.files?.[0]) pick(); if (file.files?.[0]) void useBlob(file.files[0], file.files[0].name); file.value = ''; };
for (const view of VIEWS) for (const id of [view, `play-${view}`]) $(id).onclick = () => { if (!recorder) play(view); };
$('where').oninput = drawBits;
codeBox.value = SPEECH_RECIPE;
codeBox.oninput = () => void decode();
$('reset').onclick = () => { codeBox.value = SPEECH_RECIPE; void decode(true); };
$('save').onclick = () => save(encodeWav(views.after.audio, RATE), 'audio/wav', 'chip-voice.wav');
$('save-bits').onclick = () => save(pack(bits), 'application/octet-stream', 'chip-voice.bin');
new ResizeObserver(() => {
  for (const view of VIEWS) setAudio(view, views[view].audio);
  drawBits();
}).observe($('bits'));
void useLine($('lines').querySelector('button')!, LINES[0][1], false);
