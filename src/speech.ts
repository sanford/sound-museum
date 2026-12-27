import { bitsPerSecond, encode, pack } from './engines/cvsd.ts';
import type { DacStream } from './engines/types.ts';
import { encodeWav, streamToAudio } from './lib/audio.ts';
import { createEditor } from './lib/editor.ts';
import { createPlayer, hush, RATE, sharedContext } from './lib/player.ts';
import { drawBits, surface } from './lib/scope.ts';
import { LINES, readRecording } from './lib/recording.ts';
import { evenOut, prepare, resample, robotVoice } from './lib/voice.ts';
import { run } from './recipes/client.ts';
import { SPEECH_RECIPE } from './recipes/speech.ts';

const CLOCK = 3579545 / 4;
const MAX_SECONDS = 8;
/** How many bits the close-up shows. */
const CLOSE_UP = 96;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

type Audio = Float32Array<ArrayBuffer>;
const players = {
  before: createPlayer($('before'), { small: true, label: 'The source recording' }),
  even: createPlayer($('even'), { small: true, label: 'The evened-out voice' }),
  after: createPlayer($('after'), { small: true, label: 'What the chip says' }),
};
let made: Audio = new Float32Array(0);
let bits = new Uint8Array(0);
let stream: DacStream | undefined;

/** The bits around the place the slider points to. */
function drawCloseUp() {
  $('where').style.setProperty('--at', String($<HTMLInputElement>('where').valueAsNumber / 1000));
  const first = Math.round((Math.max(0, bits.length - CLOSE_UP) * $<HTMLInputElement>('where').valueAsNumber) / 1000);
  drawBits($<HTMLCanvasElement>('bits'), bits.subarray(first, first + CLOSE_UP), stream?.values.slice(first, first + CLOSE_UP) ?? []);
}

// ---- the chip

let typing = 0;
const editor = createEditor($('computer'), {
  label: 'The chip’s program', corner: 'HC-55516', embedded: true,
  run: () => void decode(true),
  changed() { editor.say(''); $<HTMLButtonElement>('reset').disabled = false; clearTimeout(typing); typing = window.setTimeout(() => { if (!players.after.playing) void decode(false, true); }, 400); },
  obey({ name }, takeAway) { takeAway(); if (name === 'run') void decode(true); else editor.say(`${name.toUpperCase()} works in the sandbox.`); },
});

/** Turn the bits back into sound. While the visitor is still typing it is `quiet` about mistakes. */
async function decode(thenPlay = false, quiet = false) {
  clearTimeout(typing);
  const code = editor.box.value;
  $<HTMLButtonElement>('reset').disabled = code === SPEECH_RECIPE;
  const reply = await run({ code, clock: CLOCK, maxCycles: 4 * MAX_SECONDS * CLOCK, bits });
  if (!reply || code !== editor.box.value) return;
  if (reply.error !== undefined) {
    if (!quiet) editor.say(reply.error, reply.line ?? 0);
    return;
  }
  editor.say('');
  stream = reply.result.stream;
  made = streamToAudio(stream, CLOCK, RATE);
  players.after.load(made);
  drawCloseUp();
  if (thenPlay) players.after.play();
}

/** Squeeze a sound into bits, then decode them. */
async function use(sound: Audio, name: string, thenPlay = false) {
  const clip = sound.slice(0, MAX_SECONDS * RATE);
  if (!clip.length) { $('source').textContent = 'That recording is silent. Try again?'; return; }
  for (const player of Object.values(players)) player.reset();
  players.before.load(clip.map((v) => v * 0.95));
  const even = evenOut(clip, RATE);
  players.even.load(even.map((v) => v * 0.95));
  bits = encode(resample(even, RATE, bitsPerSecond(CLOCK)));
  $('source').textContent = name;
  const bytes = Math.ceil(bits.length / 8);
  $('size').textContent = `Orange bits go up and blue bits go down. ${(clip.length / RATE).toFixed(1)} seconds became ${bits.length.toLocaleString('en-US')} bits, or ${(bytes / 1024).toFixed(1)} KB. As a CD recording it would take ${((clip.length / RATE) * 88.2).toFixed(0)} KB.`;
  await decode(thenPlay);
}

async function useBlob(blob: Blob, name: string, thenPlay = true, trimmed = false) {
  try {
    const mono = await readRecording(blob);
    await use(trimmed ? mono : prepare(mono, RATE), name, thenPlay);
  } catch {
    $('source').textContent = 'This browser can’t read that file.';
  }
}

// ---- recording

let recorder: MediaRecorder | undefined;

/** Draw the voice as it comes in, from left to right across the time allowed. */
function watch(mic: MediaStream, current: MediaRecorder) {
  const context = sharedContext();
  const source = context.createMediaStreamSource(mic);
  const ear = context.createAnalyser();
  ear.fftSize = 2048;
  source.connect(ear);
  const heard = new Float32Array(ear.fftSize);
  const canvas = players.before.lend(true);
  const loud = new Float32Array(Math.max(1, canvas.clientWidth));
  const started = performance.now();
  let loudest = 0.05; // quiet microphones still fill the display
  let last = 0;
  const frame = () => {
    if (current.state !== 'recording') { source.disconnect(); players.before.lend(false); return; }
    const seconds = Math.min(MAX_SECONDS, (performance.now() - started) / 1000);
    ear.getFloatTimeDomainData(heard);
    const level = heard.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    loudest = Math.max(loudest, level);
    const x = Math.floor((seconds / MAX_SECONDS) * (loud.length - 1));
    loud.fill(level, last, x + 1);
    last = x + 1;
    const { g, h } = surface(canvas);
    g.fillStyle = '#ffab40';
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
  for (const b of document.querySelectorAll<HTMLButtonElement>('#choose,#lines button')) b.disabled = on;
}

async function record() {
  if (recorder) { recorder.stop(); return; }
  hush();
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
$('where').oninput = drawCloseUp;
editor.show(SPEECH_RECIPE);
$('run').onclick = () => void decode(true);
$('reset').onclick = () => { editor.show(SPEECH_RECIPE); void decode(true); };
$('save').onclick = () => save(encodeWav(made, RATE), 'audio/wav', 'chip-voice.wav');
$('save-bits').onclick = () => save(pack(bits), 'application/octet-stream', 'chip-voice.bin');
new ResizeObserver(drawCloseUp).observe($('bits'));
/** The address can name a line, as in /speech/#i-hunger. */
const first = Math.max(0, LINES.findIndex(([, name]) => name === location.hash.slice(1)));
void useLine($('lines').querySelectorAll('button')[first], LINES[first][1], false);
