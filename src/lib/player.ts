import { rough, seconds } from '../analysis/kit.ts';
import { loopPoints, nextRise } from './audio.ts';
import { pitchedShare, tooQuick, trackPitch, type Heard as Pitch } from './pitch.ts';
import { drawRows, planRows, type Plan } from './rows.ts';
import { drawPeaks, drawPitchLine, drawPitchSteps, measurePeaks, type Peaks } from './scope.ts';

export const RATE = 48000;
export const VOLUME = 0.4;

// ---- shared by everything on the page that makes sound

let context: AudioContext | undefined;
export function sharedContext() {
  context ??= new AudioContext();
  void context.resume();
  return context;
}

let quiet: (() => void) | undefined;
/** Only one thing plays at a time. Whatever is about to play gives a way to stop it, and the last one stops. */
export function takeTurn(stop: () => void) {
  if (quiet !== stop) quiet?.();
  quiet = stop;
}
export function hush() { quiet?.(); }

export function source(on: AudioContext, heard: Float32Array<ArrayBuffer>) {
  const buffer = on.createBuffer(1, heard.length, RATE);
  buffer.copyToChannel(heard, 0);
  const node = on.createBufferSource();
  const gain = on.createGain();
  gain.gain.value = VOLUME;
  node.buffer = buffer;
  node.connect(gain).connect(on.destination);
  return { node, gain };
}

/** Fade out over a few thousandths of a second, because stopping dead in the middle of a wave makes a click. */
export function fadeOut({ node, gain }: { node: AudioBufferSourceNode; gain: GainNode }) {
  const now = node.context.currentTime;
  node.onended = null;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setTargetAtTime(0, now, 0.002);
  node.stop(now + 0.02);
}

// ---- the player

export interface PlayerOptions {
  /** The name of what it plays, always shown in the upper left. A sound can bring its own. */
  label?: string;
  /** Leave out speed and pitch, where there is little room. */
  small?: boolean;
  /** Show the waves in rows, one behind another. */
  rows?: boolean;
  /** Settles once the sound is ready to play. False if it never will be. */
  ready?: () => Promise<boolean>;
  /** Called whenever the player starts, stops or moves on. */
  moved?: () => void;
}
/** How a sound is first shown, until the visitor zooms or drags. Playing from there plays all of it. */
export interface Opening {
  /** The name of the sound, if it is not the player’s own label. */
  name?: string;
  /** A few words about the view, shown after the name. */
  caption: string;
  /** The part on show, in samples. Leave it out to show it all. */
  view?: { from: number; to: number };
  /** Start with Loop on. The view must then hold whole waves exactly, so that it joins up. */
  loop?: boolean;
  /** Draw something other than the wave. `done` is how much has played, from 0 to 1, or -1. */
  paint?: (canvas: HTMLCanvasElement, done: number) => void;
  /** The pitches the program plays, and how long each lasts. They are drawn over the wave, however far in the visitor zooms. */
  pitches?: [hz: number, ticks: number][];
  /** Another sound to draw faintly behind this one, to compare with. */
  before?: Float32Array;
  /** Give that sound a strip of its own above the wave instead, when the two would hide each other. */
  above?: boolean;
}
export type Player = ReturnType<typeof createPlayer>;

const LEAST = 0.002 * RATE;
/** The speeds a click steps through, from full speed down, and then around again. */
const SPEEDS = [1, 0.5, 0.25, 0.1];
const ICONS = { play: 'M7 4v16l13-8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z' };

const across = (s: number) => (s < 0.0995 ? `${s * 1000 < 9.95 ? Number((s * 1000).toFixed(1)) : Math.round(s * 1000)} thousandths of a second` : seconds(s));

/**
 * Turn an element into a player for exploring a sound: its wave, a position bar, and controls to zoom, loop, slow it
 * down and draw its pitch.
 */
export function createPlayer(host: HTMLElement, { label = 'Waveform', small = false, rows = false, ready = () => Promise.resolve(true), moved = () => {} }: PlayerOptions = {}) {
  host.classList.add('player');
  host.classList.toggle('small', small);
  host.innerHTML = `<div class="player-top">
      <div class="player-name"><b></b> <span class="player-note" role="status"></span></div>
      <label class="chip loop"><input type="checkbox">Loop</label>
      ${rows ? '<label class="chip rows"><input type="checkbox" checked>Waves</label>' : ''}
      ${small ? '' : '<label class="chip pitch"><input type="checkbox">Pitch</label>'}
    </div>
    <canvas tabindex="0" role="button" title="Click to play or pause"></canvas>
    <input type="range" class="seek" min="0" max="1000" step="any" value="0" aria-label="Position">
    <div class="player-bar">
      <button class="player-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg></button>
      <button class="player-back" aria-label="Back to the start" title="Back to the start"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h3v14H5zM20 5v14L9 12z"/></svg></button>
      <span class="player-time"><b></b> / <span></span></span>
      <div class="player-tools" role="group" aria-label="Look closer">
        <button class="speed" title="Change the speed"></button>
        <label>Zoom <input type="range" class="zoom" min="0" max="1000" value="0"></label>
      </div>
    </div>`;
  const find = <T extends Element>(selector: string) => host.querySelector(selector) as T;
  const wave = find<HTMLCanvasElement>('canvas'), seekBar = find<HTMLInputElement>('.seek'), button = find<HTMLButtonElement>('.player-play'), back = find<HTMLButtonElement>('.player-back');
  const icon = find<SVGPathElement>('.player-play path'), clock = find<HTMLElement>('.player-time b'), total = find<HTMLElement>('.player-time span'), noted = find<HTMLElement>('.player-note');
  const loopLabel = find<HTMLElement>('.loop'), loopBox = find<HTMLInputElement>('.loop input');
  const pitchBox = host.querySelector<HTMLInputElement>('.pitch input'), speedButton = find<HTMLButtonElement>('.speed');
  const rowsBox = host.querySelector<HTMLInputElement>('.rows input'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const zoomBar = find<HTMLInputElement>('.zoom');

  let audio: Float32Array<ArrayBuffer> = new Float32Array(0);
  let peaks: Peaks = [], behind: Peaks | undefined;
  /** The part of the sound on show, in samples, when zoomed in. */
  let look: { from: number; to: number } | undefined;
  /** Where playing starts from next, in samples. */
  let cursor = 0;
  let speed = 1;
  /** Something to say about the sound itself, such as that it is still loading. */
  let message = '';
  /** Something else is using the wave’s place, such as a recording being made. */
  let lent = false;
  /** `from` is the sample at which it was at time `started`. */
  let playing: { node: AudioBufferSourceNode; gain: GainNode; started: number; from: number; until: number; speed: number; part: typeof look; loop?: [from: number, to: number] } | undefined;

  let opening: Opening | undefined;
  /** Still on the view it opened with, which the visitor’s own zooming replaces. */
  const untouched = () => !!opening && look === opening.view;
  const span = () => (look ? look.to - look.from : audio.length);
  const looping = () => !!look && loopBox.checked;
  /** Looping the whole waves it opened with, which need no trimming. */
  const exact = () => looping() && untouched() && !!opening?.loop;
  /** Where the back button goes. */
  const home = () => (exact() ? look!.from : 0);
  const position = () => {
    if (!playing) return cursor;
    const at = playing.from + (playing.node.context.currentTime - playing.started) * RATE * playing.speed;
    if (!playing.loop) return Math.min(at, playing.until);
    const [from, to] = playing.loop;
    return from + ((at - from) % (to - from));
  };

  // ---- playing

  /** Fade in and out over the first and last moments, because cutting into the middle of a wave makes a click. */
  function softenEnds() {
    if (!playing) return;
    const { gain, until, loop, from, started, node } = playing, now = node.context.currentTime;
    if (loop) {
      if (started !== now) return;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(VOLUME, now + 0.002);
      return;
    }
    const left = (until - position()) / (RATE * playing.speed), edge = Math.min(0.002, left / 8);
    if (left <= 0) return;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(started === now && from ? 0 : VOLUME, now);
    gain.gain.linearRampToValueAtTime(VOLUME, now + edge);
    gain.gain.setValueAtTime(VOLUME, now + left - edge);
    gain.gain.linearRampToValueAtTime(0, now + left);
  }

  /** Stop, and remember the place. */
  function pause() {
    if (!playing) return;
    cursor = position();
    fadeOut(playing);
    playing = undefined;
    draw();
  }

  /** Play on from the marker. Zoomed in, only the part on show plays, unless that is just how the sound was opened. */
  function play() {
    pause();
    if (!audio.length) return;
    takeTurn(pause);
    const on = sharedContext();
    const loop = !looping() ? undefined : exact() ? [look!.from, look!.to] as [number, number] : loopPoints(audio, look!.from, look!.to);
    const part = untouched() ? undefined : look;
    const [first, until] = loop ?? [part?.from ?? 0, part?.to ?? audio.length];
    const from = cursor >= first && cursor < until ? cursor : first;
    const { node, gain } = source(on, audio);
    node.playbackRate.value = speed;
    node.onended = () => { pause(); cursor = part?.from ?? 0; draw(); };
    if (loop) {
      node.loop = true;
      node.loopStart = first / RATE;
      node.loopEnd = until / RATE;
      node.start(0, from / RATE);
    } else node.start(0, from / RATE, (until - from) / RATE);
    playing = { node, gain, started: on.currentTime, from, until, speed, part: look, loop };
    softenEnds();
    requestAnimationFrame(tick);
  }
  let ticking = 0;
  function tick(now: number) {
    // Starting again before the last frame has run would leave two of these going
    if (!playing || now === ticking) return;
    ticking = now;
    draw();
    requestAnimationFrame(tick);
  }

  async function toggle() {
    if (lent) return;
    if (playing) return pause();
    if (await ready()) play();
  }

  /** Move the marker, bringing it into view, and carry on playing from there. */
  function seek(to: number) {
    const again = !!playing;
    pause();
    cursor = Math.max(0, Math.min(to, audio.length - 1));
    if (look && !untouched() && (cursor < look.from || cursor >= look.to)) frameOn(cursor - span() / 2, span());
    if (again) play(); else draw();
  }

  let following = 0;
  /** Keep playing what is on show while the visitor zooms or drags. */
  function followSoon() {
    if (!playing || playing.part === look || following) return;
    following = window.setTimeout(() => { following = 0; if (playing && playing.part !== look) play(); }, 60);
  }

  function setSpeed(next: number) {
    speed = next;
    speedButton.textContent = next === 1 ? '1.0x' : `${next}x`;
    speedButton.ariaLabel = `Speed: ${speedButton.textContent}`;
  }

  // ---- looking closer

  /** Show part of the sound. Anything as long as the sound shows all of it. */
  function frameOn(from: number, wide: number) {
    wide = Math.max(Math.min(LEAST, audio.length), wide);
    from = Math.max(0, Math.min(from, audio.length - wide));
    look = wide < audio.length - 0.5 ? { from, to: from + wide } : undefined;
    lookChanged();
  }

  /** Zoom by a factor, keeping the point `at`, from 0 to 1 across the view, where it is: the marker, if it has a place of its own. */
  function zoom(factor: number, at?: number) {
    const from = look?.from ?? 0, place = position();
    at ??= (place > from || !from) && place < from + span() ? (place - from) / span() : 0.5;
    const wide = Math.max(Math.min(LEAST, audio.length), Math.min(audio.length, span() * factor));
    frameOn(from + (span() - wide) * at, wide);
  }

  let gliding = 0;
  /** The zoom keys glide, so that you can see where you are going. */
  function glide(factor: number) {
    cancelAnimationFrame(gliding);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return zoom(factor);
    const start = performance.now();
    let done = 0;
    const step = (now: number) => {
      const next = Math.min(1, Math.max(0, now - start) / 220);
      zoom(factor ** (next - done));
      done = next;
      if (done < 1) gliding = requestAnimationFrame(step);
    };
    gliding = requestAnimationFrame(step);
  }

  function lookChanged() {
    peaks = measurePeaks(audio, wave.clientWidth, look?.from, look?.to);
    behind = opening?.before && measurePeaks(opening.before, wave.clientWidth, look?.from ?? 0, look?.to ?? audio.length);
    if (!playing && look && !untouched() && (cursor < look.from || cursor >= look.to)) cursor = look.from;
    const most = audio.length / Math.min(LEAST, audio.length || 1);
    zoomBar.value = String(most > 1 ? Math.round((1000 * Math.log(audio.length / span())) / Math.log(most)) : 0);
    zoomBar.style.setProperty('--at', String(zoomBar.valueAsNumber / 1000));
    zoomBar.setAttribute('aria-valuetext', look ? `${across(span() / RATE)} across` : 'The whole sound');
    loopLabel.style.visibility = look ? 'visible' : 'hidden';
    const share = (at: number) => String(audio.length ? at / audio.length : 0);
    seekBar.style.setProperty('--from', share(look?.from ?? 0));
    seekBar.style.setProperty('--to', share(look?.to ?? 0));
    draw();
    note();
    followSoon();
    trackSoon();
  }

  /** One short line: the most useful thing to know about what is on show. */
  function note() {
    let round = '';
    if (look && looping() && !exact()) {
      const [from, to] = loopPoints(audio, look.from, look.to);
      const rate = (RATE * speed) / (to - from);
      if (rate >= 25) round = `A note of its own: ${rough(rate)} repeats a second`;
    }
    const inView = (p: Pitch) => !look || (p.at >= look.from && p.at <= look.to);
    const pitch = !pitchBox?.checked || track.audio !== audio ? '' : !track.steady ? 'No steady pitch to draw' : tooQuick(track.shown.filter(inView)) ? 'Too quick to follow. Zoom in to see the pitch' : 'Each dot is the pitch at that moment';
    noted.textContent = lent ? 'Listening' : round || pitch || (untouched() || opening?.pitches ? opening!.caption : look ? `Showing ${across(span() / RATE)}` : message);
  }

  /** The pitch of the sound on show. It takes a moment to work out, so it waits until the view has settled. */
  const track: { audio?: Float32Array; steady: boolean; whole: Pitch[]; shown: Pitch[]; range: [number, number]; view: string } = { steady: false, whole: [], shown: [], range: [50, 5000], view: '' };
  let tracking = 0;
  function trackSoon() {
    clearTimeout(tracking);
    if (pitchBox?.checked) tracking = window.setTimeout(findPitch, 120);
  }
  function findPitch() {
    const moments = 500;
    if (track.audio !== audio) {
      const whole = trackPitch(audio, RATE, 0, audio.length, moments);
      const sorted = whole.map((p) => p.hz).sort((a, b) => a - b);
      // Leave a few stray points out of the scale
      const range: [number, number] = [sorted[Math.floor(sorted.length * 0.02)] ?? 50, sorted[Math.floor(sorted.length * 0.98)] ?? 5000];
      Object.assign(track, { audio, whole, shown: whole, range, view: '', steady: pitchedShare(audio, whole, moments) >= 0.12 });
    }
    const view = look ? `${look.from} ${look.to}` : '';
    if (view !== track.view) {
      track.view = view;
      track.shown = look ? [...trackPitch(audio, RATE, look.from, look.to, moments), ...track.whole.filter((p) => p.at < look!.from || p.at > look!.to)] : track.whole;
    }
    draw();
    note();
  }

  // ---- drawing

  /** The rows, unless the visitor is looking closer or at the pitch. */
  let wantRows = rows;
  const inRows = () => wantRows && !look && !pitchBox?.checked;
  let plan: Plan | undefined, planned: Float32Array | undefined;
  let named: boolean | undefined;
  function draw() {
    if (lent) return;
    host.classList.toggle('in-rows', inRows());
    // Lit only while the rows are really on show. A click brings them back
    if (rowsBox) rowsBox.checked = inRows();
    const from = look?.from ?? 0, at = position();
    if (wave.clientWidth && untouched() && opening!.paint) opening!.paint(wave, at > 0 && audio.length ? at / audio.length : -1);
    else if (wave.clientWidth && inRows() && audio.length > 1) {
      if (planned !== audio) { plan = planRows(audio, RATE); planned = audio; }
      drawRows(wave, audio, plan!, peaks, at, !playing && at <= 0, !calm.matches);
    } else if (wave.clientWidth) {
      const line = !!pitchBox?.checked && track.audio === audio && track.steady, steps = !line && opening?.pitches;
      drawPeaks(wave, peaks, at > from ? (at - from) / span() : -1, line || !!steps, behind, opening?.above);
      if (steps) drawPitchSteps(wave, steps, from / audio.length, (from + span()) / audio.length);
      if (line) drawPitchLine(wave, track.shown.map((p) => ({ x: (p.at - from) / span(), hz: p.hz })), track.range);
    }
    const share = audio.length ? at / audio.length : 0;
    seekBar.value = String(share * 1000);
    seekBar.style.setProperty('--at', String(share));
    back.disabled = at <= home();
    clock.textContent = (at / RATE).toFixed(2);
    total.textContent = `${(audio.length / RATE).toFixed(2)} s`;
    seekBar.setAttribute('aria-valuetext', `${(at / RATE).toFixed(2)} of ${(audio.length / RATE).toFixed(2)} seconds`);
    if (named !== !!playing) {
      named = !!playing;
      icon.setAttribute('d', named ? ICONS.pause : ICONS.play);
      button.ariaLabel = button.title = named ? 'Pause' : 'Play';
    }
    moved();
  }

  // ---- controls

  button.onclick = () => void toggle();
  // Zoomed in, go to the start of the part on show first, then to the start of the sound
  back.onclick = () => seek(look && !untouched() && position() > look.from ? look.from : home());
  seekBar.oninput = () => seek((seekBar.valueAsNumber / 1000) * audio.length);
  seekBar.onkeydown = (e) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (by) { e.preventDefault(); seek(position() + (by * span()) / 50); }
  };
  speedButton.onclick = () => {
    // The speed changes at once, even in the middle of a sound
    if (playing) Object.assign(playing, { from: position(), started: playing.node.context.currentTime });
    setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]);
    note();
    if (!playing) return;
    playing.speed = playing.node.playbackRate.value = speed;
    // Not a fresh start, so there is nothing to fade in
    const { gain, node } = playing, now = node.context.currentTime;
    if (playing.loop) return;
    const left = (playing.until - playing.from) / (RATE * speed), edge = Math.min(0.002, left / 8);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(VOLUME, now);
    gain.gain.setValueAtTime(VOLUME, now + left - edge);
    gain.gain.linearRampToValueAtTime(0, now + left);
  };
  zoomBar.oninput = () => {
    cancelAnimationFrame(gliding);
    // Every step of the slider zooms by the same factor
    if (audio.length) zoom((audio.length * (Math.min(LEAST, audio.length) / audio.length) ** (zoomBar.valueAsNumber / 1000)) / span());
  };
  zoomBar.onkeydown = (e) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (by) { e.preventDefault(); zoomBar.value = String(zoomBar.valueAsNumber + by * 40); zoomBar.dispatchEvent(new Event('input')); }
  };
  loopBox.onchange = () => { if (playing) play(); note(); draw(); };
  if (pitchBox) pitchBox.onchange = lookChanged;
  if (rowsBox) rowsBox.onchange = () => {
    wantRows = rowsBox.checked;
    if (!wantRows) return lookChanged();
    if (pitchBox) pitchBox.checked = false;
    frameOn(0, audio.length);
  };

  const slide = (samples: number) => { if (look) frameOn(look.from + samples, span()); };
  wave.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const along = (by: number) => (look ? slide(by * span()) : seek(position() + (by * audio.length) / 4));
    const act = { '+': () => glide(1 / 3), '=': () => glide(1 / 3), '-': () => glide(3), 0: () => frameOn(0, audio.length), ArrowLeft: () => along(-0.2), ArrowRight: () => along(0.2), Home: () => seek(0), End: () => frameOn(audio.length, span()), Enter: () => void toggle(), ' ': () => void toggle() }[e.key];
    if (act) { e.preventDefault(); act(); }
  };
  wave.addEventListener('wheel', (e) => {
    const box = wave.getBoundingClientRect();
    if (e.ctrlKey) { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.01), (e.clientX - box.left) / box.width); }
    else if (look && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); slide((e.deltaX / box.width) * span()); }
  }, { passive: false });

  // One finger or the mouse drags the wave along. Two fingers zoom. A tap or click still plays.
  const down = new Map<number, number>();
  let dragged = 0;
  wave.onpointerdown = (e) => { if (!down.size) dragged = 0; down.set(e.pointerId, e.clientX); };
  wave.onpointermove = (e) => {
    const was = down.get(e.pointerId);
    if (was === undefined) return;
    const box = wave.getBoundingClientRect();
    const other = [...down].find(([finger]) => finger !== e.pointerId)?.[1];
    dragged += Math.abs(e.clientX - was);
    if (dragged > 5) wave.setPointerCapture(e.pointerId);
    if (other !== undefined) {
      const before = Math.max(20, Math.abs(was - other)), after = Math.max(20, Math.abs(e.clientX - other));
      zoom(before / after, ((e.clientX + other) / 2 - box.left) / box.width);
    } else if (dragged > 5) slide(((was - e.clientX) / box.width) * span());
    down.set(e.pointerId, e.clientX);
  };
  wave.onpointerup = wave.onpointercancel = (e) => { down.delete(e.pointerId); };
  wave.onclick = () => { if (dragged <= 5) void toggle(); };

  function load(next: Float32Array<ArrayBuffer>, how?: Opening) {
    pause();
    const kept = look && !untouched() ? { from: look.from, wide: span() } : undefined;
    audio = next;
    cursor = 0;
    // Later versions of the same sound leave Loop as the visitor has it
    if (how?.loop && !opening) loopBox.checked = true;
    opening = how;
    title(how?.name ?? label);
    if (kept) return frameOn(kept.from, kept.wide);
    if (how?.view && how.view.to >= audio.length) how.view = undefined;
    look = how?.view;
    cursor = home();
    lookChanged();
  }

  function title(name: string) {
    find<HTMLElement>('.player-name b').textContent = name;
    wave.setAttribute('aria-label', `${name}. Enter plays or pauses. Plus and minus zoom, and the arrow keys move along.`);
  }
  title(label);

  let wide = 0, tall = 0;
  new ResizeObserver(() => { if (wave.clientWidth !== wide || wave.clientHeight !== tall) { wide = wave.clientWidth; tall = wave.clientHeight; lookChanged(); } }).observe(wave);
  setSpeed(1);
  lookChanged();

  return {
    host, play, pause, toggle, seek,
    /** Stop, and go back to the start. */
    stop() { pause(); cursor = home(); draw(); },
    get playing() { return !!playing; },
    /** How far through the sound it is, from 0 to 1, or -1 when it is not playing. */
    get progress() { return playing ? position() / audio.length : -1; },
    /** Give it a sound to play, from the start. If the visitor has zoomed in, their view stays as it is. */
    load,
    /** Change the sound while it plays, without a click: both cross zero on the way up as one hands over to the other. */
    swap(next: Float32Array<ArrayBuffer>, how?: Opening) {
      const old = playing, was = audio, place = position();
      if (!old || old.loop || !untouched() && look) { const at = old ? place : 0; load(next, how); cursor = Math.min(at, next.length - 1); return play(); }
      const on = old.node.context as AudioContext, soon = on.currentTime + 0.005, fade = 0.004;
      const then = place + 0.005 * RATE * speed, rise = nextRise(was, then, 0.03 * RATE);
      const at = rise < 0 ? soon : soon + (rise - then) / (RATE * speed);
      // The first moments of a sound are still settling, so join it a little way in
      const settled = Math.min(0.1 * RATE, next.length / 4), joined = nextRise(next, settled), from = joined < 0 ? settled : joined;
      old.gain.gain.cancelScheduledValues(on.currentTime);
      old.gain.gain.setValueAtTime(VOLUME, at);
      old.gain.gain.linearRampToValueAtTime(0, at + fade);
      old.node.onended = null;
      old.node.stop(at + fade);
      playing = undefined;
      load(next, how);
      const { node, gain } = source(on, next);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(VOLUME, at + fade);
      node.playbackRate.value = speed;
      node.onended = () => { pause(); cursor = 0; draw(); };
      node.start(at, from / RATE);
      playing = { node, gain, started: at, from, until: next.length, speed, part: look };
      requestAnimationFrame(tick);
    },
    /** In the middle of changing from one sound to another. */
    get swapping() { return !!playing && playing.started + 0.004 > playing.node.context.currentTime; },
    /** A few words about the sound itself, such as that it is still loading. */
    say(text: string) { message = text; note(); },
    /** Lend out the canvas for something else to draw on, or take it back. The controls are off meanwhile. */
    lend(on: boolean) {
      pause();
      lent = on;
      host.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input,button').forEach((control) => { control.disabled = on; });
      if (on) note(); else lookChanged();
      return wave;
    },
    /** Go back to the whole sound at full speed. */
    reset() {
      pause();
      cursor = 0;
      look = opening?.view;
      loopBox.checked = false;
      setSpeed(1);
      lookChanged();
    },
  };
}
