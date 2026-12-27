import { exhibits, wall } from './exhibits/index.ts';
import { streamToAudio } from './lib/audio.ts';
import { drawPeaks, measurePeaks, type Peaks } from './lib/scope.ts';

const RATE = 48000;
/** Some sounds run for half a minute. This is only a taste. */
const MAX_SECONDS = 4;
const KEYS = 'QWERTYASDFGH';
const BASE = import.meta.env.BASE_URL;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const scope = $<HTMLCanvasElement>('scope');

const rendered = new Map<number, Float32Array<ArrayBuffer>>();
let context: AudioContext | undefined;
let playing: { node: AudioBufferSourceNode; started: number } | undefined;
let audio: Float32Array<ArrayBuffer>;
let peaks: Peaks = [];

function render(i: number): Float32Array<ArrayBuffer> {
  let out = rendered.get(i);
  if (!out) {
    const { game, sound } = wall[i];
    const stream = sound.engine.render(sound.params, MAX_SECONDS * game.clock, game.clock);
    out = streamToAudio(stream, game.clock, RATE);
    const fade = stream.truncated ? RATE / 2 : 0;
    for (let k = 0; k < fade; k++) out[out.length - 1 - k] *= k / fade;
    rendered.set(i, out);
  }
  return out;
}

const pads = wall.map(({ sound }, i) => {
  const b = document.createElement('button');
  const icon = document.createElement('img');
  icon.src = BASE + sound.icon;
  icon.alt = '';
  const name = document.createElement('span');
  name.textContent = sound.name;
  const key = document.createElement('kbd');
  key.textContent = KEYS[i];
  key.ariaHidden = 'true';
  b.append(icon, name, key);
  b.onclick = () => play(i);
  $('pads').append(b);
  return b;
});

function draw() {
  drawPeaks(scope, peaks, playing && context ? ((context.currentTime - playing.started) * RATE) / audio.length : -1);
}

function tick() {
  draw();
  if (playing) requestAnimationFrame(tick);
}

function stop() {
  if (!playing) return;
  playing.node.onended = null;
  playing.node.stop();
  playing = undefined;
  pads.forEach((p) => p.classList.remove('playing'));
}

function load(i: number) {
  audio = render(i);
  peaks = measurePeaks(audio, scope.clientWidth);
}

/** Like the original sound board, this plays one sound at a time: each cuts off the last. */
function play(i: number) {
  stop();
  load(i);
  context ??= new AudioContext();
  void context.resume();
  const buffer = context.createBuffer(1, audio.length, RATE);
  buffer.copyToChannel(audio, 0);
  const node = context.createBufferSource();
  const gain = context.createGain();
  gain.gain.value = 0.4;
  node.buffer = buffer;
  node.connect(gain).connect(context.destination);
  node.onended = () => { stop(); draw(); };
  node.start();
  playing = { node, started: context.currentTime };
  pads[i].classList.add('playing');

  const { game, sound } = wall[i];
  $('now').textContent = `${sound.name}, ${game.title}`;
  const how = $<HTMLAnchorElement>('how');
  how.href = `${BASE}${game.id}/#${sound.slug}`;
  how.textContent = 'See how it works';
  how.hidden = false;
  requestAnimationFrame(tick);
}

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const i = KEYS.indexOf(e.key.toUpperCase());
  if (i >= 0 && e.key.length === 1) play(i);
});

for (const { game, year, shots } of exhibits) {
  const a = document.createElement('a');
  a.className = 'marquee';
  a.href = `${BASE}${game.id}/`;
  a.innerHTML = `<div class="title"><h3><picture><source media="(prefers-reduced-motion: reduce)"><img width="372" height="56"></picture></h3><p></p></div><div class="shots"></div>`;
  a.querySelector('source')!.srcset = BASE + game.logo.still;
  const logo = a.querySelector('img')!;
  logo.src = BASE + game.logo.moving;
  logo.alt = game.title;
  a.querySelector('p')!.textContent = `${game.credit.replace(/, \d+$/, '')}, ${year}. ${game.sounds.length} sounds to play, take apart and download.`;
  for (const name of shots) {
    const img = document.createElement('img');
    img.src = BASE + game.sounds.find((s) => s.name === name)!.picture;
    img.alt = '';
    a.querySelector('.shots')!.append(img);
  }
  $('games').append(a);
}

load(0);
draw();
new ResizeObserver(() => { peaks = measurePeaks(audio, scope.clientWidth); draw(); }).observe(scope);
