import { withGames } from './lib/game-links.ts';
import { byId, BLUE, choices, curve, dot, GRAY, GREEN, line, listen, picture, PINK, slider, still, words } from './lib/lesson.ts';
import { ShiftRegister } from './engines/dac.ts';
import { RATE } from './lib/player.ts';
import { loadRecording } from './lib/recording.ts';
import { surface } from './lib/scope.ts';
import { atRate, folded, pitches, power, round, smooth, stacked } from './lib/signal.ts';
import { evenOut, prepare } from './lib/voice.ts';

type Audio = Float32Array<ArrayBuffer>;
const TURN = 2 * Math.PI, whole = (n: number) => Math.round(n).toLocaleString('en-US');
/** One second of a sound that repeats a whole number of times in it, so that it can go around without a click. */
const second = (level: (seconds: number) => number): Audio => Float32Array.from({ length: RATE }, (_, i) => level(i / RATE));
const canvas = (id: string) => byId(id).querySelector('canvas')!, controls = (id: string) => byId(id).querySelector<HTMLElement>('.controls')!, note = (id: string, text: string) => { byId(id).querySelector('.hint')!.replaceChildren(...withGames(text)); };
/** The same scatter of dots each time. */
const scatter = (n: number) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

/** Air, as dots, from `left` to the edge. `push(d)` says how far the air at distance d, in pixels, is from its place. */
function air(g: CanvasRenderingContext2D, left: number, w: number, top: number, h: number, push: (d: number) => number) {
  const count = Math.round(((w - left) * h) / 95);
  for (let n = 0; n < count; n++) {
    const d = scatter(n) * (w - left + 30), x = left + d + push(d);
    if (x > left && x < w) dot(g, x, top + 5 + scatter(n + 0.5) * (h - 10), 1.7, '#8fa3c4');
  }
}
/** A coil on a magnet, with the disk or cone it is joined to. */
function driver(g: CanvasRenderingContext2D, x: number, mid: number, tall: number, moved: number, cone: number) {
  g.fillStyle = '#4b5563'; g.fillRect(x - 62, mid - 34, 14, 68); g.fillRect(x - 62, mid - 34, 40, 12); g.fillRect(x - 62, mid + 22, 40, 12);
  g.fillStyle = '#9aa4b0'; g.fillRect(x - 48, mid - 10, 30, 20);
  words(g, 'Magnet', x - 62, mid - 42, 'left', GRAY, 12);
  const at = x + moved;
  g.strokeStyle = '#ffb45c'; g.lineWidth = 3;
  for (let i = 0; i < 5; i++) { const c = at - 36 + i * 6; line(g, c, mid - 17, c, mid - 12, '#ffb45c', 3); line(g, c, mid + 12, c, mid + 17, '#ffb45c', 3); }
  line(g, at - 38, mid - 14, at - 4, mid - 14, '#d8dee4', 2); line(g, at - 38, mid + 14, at - 4, mid + 14, '#d8dee4', 2);
  g.strokeStyle = '#eef1f4'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(at + cone, mid - tall / 2); g.lineTo(at - 4, mid - 14); g.lineTo(at - 4, mid + 14); g.lineTo(at + cone, mid + tall / 2); g.stroke(); g.lineCap = 'butt';
}

// ---- 1: air

{
  const SLOW = 400, METERS = 3, SPEED = 343, c = canvas('air'), box = controls('air');
  const tone = () => second((s) => 0.8 * loud.value / 100 * Math.sin(TURN * pitch.value * s));
  const pic = picture(c, (t) => {
    const { g, w, h } = surface(c), left = 34, scale = (w - left) / METERS, long = (SPEED / pitch.value) * scale, turns = (t * pitch.value) / SLOW, most = Math.min(11, long / 7) * loud.value / 100;
    const push = (d: number) => most * Math.sin(TURN * (turns - d / long)), split = h * 0.62;
    air(g, left + 12, w, 0, split, push);
    const cone = left + push(0);
    g.fillStyle = '#4b5563'; g.fillRect(0, split / 2 - 34, 16, 68);
    g.strokeStyle = '#eef1f4'; g.lineWidth = 4; g.beginPath(); g.moveTo(cone, 12); g.lineTo(cone - 16, split / 2); g.lineTo(cone, split - 12); g.stroke();
    // The one to watch, with the place it belongs
    const d = (w - left) * 0.45, x = left + 12 + d;
    line(g, x, split / 2 - 16, x, split / 2 + 16, '#ffffff70'); dot(g, x + push(d), split / 2, 6);
    // Where the air is squeezed is a quarter of a wave away from where it has moved the most
    const mid = split + (h - split) / 2, tall = (h - split) * 0.4 * loud.value / 100;
    line(g, left, mid, w, mid);
    curve(g, left, w, (px) => mid - tall * Math.cos(TURN * (turns - (px - left - 12) / long)), GREEN);
  });
  const change = () => {
    const long = SPEED / pitch.value;
    note('air', `${whole(pitch.value)} squeezes reach your ear every second. We call that ${whole(pitch.value)} hertz, or Hz. Each wave is about ${long < 1 ? `${whole(long * 100)} centimeters` : `${long.toFixed(1)} meters`} (${whole(long * 39.37)} inches) long. ${still ? '' : 'The picture is slowed down 400 times, and the movement is drawn much bigger than life.'}`);
    pic.draw(); play.again();
  };
  const play = listen(box, tone, { changed: (on) => pic.run(on) });
  const pitch = slider(box, 'Pitch', [110, 880, 10], 440, (v) => `${v} Hz`, () => change()), loud = slider(box, 'Loudness', [10, 100, 5], 70, (v) => `${v}%`, () => change());
  change();
}

// ---- 2: shape

{
  const c = canvas('shape'), box = controls('shape'), HZ = 220;
  // Each wave has a row of its own, and their total is below. All of them are drawn to the same scale.
  const MOST = 20, TALL = 34, size = (k: number) => (TALL * 4) / Math.PI / (2 * k + 1);
  const pic = picture(c, () => {
    const { g, w, h } = surface(c), n = count.value, left = 38, right = w - 74, at = (x: number) => ((x - left) / (right - left)) * 2.5;
    let top = 6;
    for (let k = 0; k < MOST; k++) {
      const row = Math.max(12.5, 2 * size(k) + 6), mid = top + row / 2, on = k < n;
      if (on) curve(g, left, right, (x) => mid - size(k) * Math.sin(TURN * at(x) * (2 * k + 1)), PINK, 1.5);
      else line(g, left, mid, right, mid, '#ffffff1c');
      words(g, String(k + 1), left - 12, mid + 4, 'right', on ? '#ffffff' : '#ffffff40', 11);
      if (on) words(g, `${whole(HZ * (2 * k + 1))} Hz`, w - 10, mid + 4, 'right', GRAY, 11);
      top += row;
    }
    const mid = (top + h) / 2 + 2;
    line(g, 10, top + 5, w - 10, top + 5, '#ffffff50');
    curve(g, left, right, (x) => mid - TALL * stacked(at(x), n), GREEN, 3);
    words(g, '=', left - 12, mid + 7, 'right', GREEN, 22);
    words(g, `${HZ} Hz`, w - 10, mid + 4, 'right', GRAY, 11);
  });
  const play = listen(box, () => second((s) => 0.5 * stacked(s * HZ, count.value)));
  const count = slider(box, 'How many smooth waves to add together', [1, MOST, 1], 1, String, () => change());
  const change = () => {
    note('shape', count.value === 1 ? 'One smooth wave, which hums. Add some more, and watch the green one change.' : `Pink: ${count.value} smooth waves, one in each row. Green: all of them added together.${count.value > 9 ? ' That’s almost a square wave, the shape that beep makes in BLIP-64.' : ' The pitch stays the same, but it’s starting to buzz.'}`);
    pic.draw(); play.again();
  };
  change();
}

// ---- 3: noise

{
  const c = canvas('noise'), box = controls('noise'), SPEEDS = [125, 250, 500, 1000, 2000, 4000, 8000, 12000, 16000], AGAIN = 64, SECONDS = 0.008, ROWS = 8, SLOWED = 400;
  // The coin is the random number generator from the Williams sound boards
  const coin = new ShiftRegister(0x5eed), flips = Array.from({ length: 16000 * 3.5 }, () => coin.next());
  const flip = (i: number) => flips[same.value ? i % AGAIN : i % flips.length];
  // The picture has got as far as flip `at`. It moves on, in slow motion, while the sound plays.
  let at = AGAIN * ROWS, last = 0;
  const pic = picture(c, (t) => {
    const { g, w, h } = surface(c), rate = SPEEDS[speed.value], all = rate * SECONDS;
    at += ((t - last) * rate) / SLOWED; last = t;
    // The last few flips as a wave
    const tall = h * 0.4, from = at - all, x = (i: number) => ((i - from) / all) * w;
    if (same.value) for (let i = Math.ceil(from / AGAIN) * AGAIN; i < at; i += AGAIN) line(g, x(i), 0, x(i), tall, BLUE, 1.5);
    g.beginPath();
    for (let i = Math.floor(from); i < at; i++) for (const side of [i, i + 1]) g.lineTo(x(side), tall * (flip(i) ? 0.18 : 0.82));
    g.strokeStyle = GREEN; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
    // Every flip as a square, 64 to a row, with the newest at the bottom
    const top = tall + 10, wide = (w - 20) / AGAIN, high = (h - top - 10) / ROWS, first = Math.ceil(at / AGAIN - 1e-9) - ROWS;
    line(g, 10, tall, w - 10, tall);
    for (let row = 0; row < ROWS; row++) for (let n = 0; n < AGAIN; n++) {
      const i = (first + row) * AGAIN + n;
      if (i >= at) break;
      g.fillStyle = flip(i) ? GREEN : '#ffffff14';
      g.fillRect(10 + n * wide, top + row * high, wide - 1, high - 2);
    }
  });
  const play = listen(box, () => {
    // Whole flips, and whole repeats, so that it goes around without a seam
    const each = RATE / SPEEDS[speed.value], turn = each * AGAIN, long = Math.floor((RATE * 3.5) / turn) * turn;
    return Float32Array.from({ length: long }, (_, i) => (flip(Math.floor(i / each)) ? 0.4 : -0.4));
  }, { changed: (on) => pic.run(on) });
  const same = choices(box, 'The flips', [['Random', false], ['Repeat 64', true]], false, () => change());
  const speed = slider(box, 'Coin flips', [0, SPEEDS.length - 1, 1], 7, (i) => `${whole(SPEEDS[i])} a second`, () => change());
  const change = () => {
    const now = SPEEDS[speed.value], hz = now / AGAIN;
    note('noise', `Each square is one flip, 64 to a row. ${same.value ? `Every row is the same, so they line up. The row starts over ${hz < 10 ? Number(hz.toFixed(1)) : whole(hz)} times a second. ${hz >= 60 ? 'That’s fast enough to be a note.' : hz >= 20 ? 'That’s a very low buzz.' : 'That’s too slow for a note, so you hear a rhythm.'}` : `No two rows match. ${now >= 8000 ? 'You hear a hiss. Slide it down and listen to it come apart.' : now >= 1000 ? 'You hear a rough, gritty roar.' : 'Now you can hear the separate crackles.'}`}${still ? '' : ` While you listen, the picture runs ${SLOWED} times slower than the sound.`}`);
    pic.draw(); play.again();
  };
  change();
}

// ---- 4: microphone

{
  const c = canvas('mic'), box = controls('mic'), trace: number[] = [];
  let was = 0, busy = 0, clock = 0;
  const pic = picture(c, (t) => {
    const { g, w, h } = surface(c), x = 92, mid = h / 2;
    if (play.on) disk.set(Math.round(100 * Math.sin(TURN * 0.6 * t)));
    // The disk has a little weight, so it follows the hand smoothly
    const dt = Math.min(0.05, t - clock), place = play.on ? 100 * Math.sin(TURN * 0.6 * t) : still ? disk.value : was + (disk.value - was) * (1 - Math.exp(-dt * 11));
    if (dt > 0) { trace.push((place - was) / dt / 620); clock = t; was = place; }
    const left = 170, room = Math.max(10, Math.floor((w - left) / 2));
    if (trace.length > room) trace.splice(0, trace.length - room);
    driver(g, x, mid, h * 0.66, (place / 100) * 13, 0);
    line(g, left, mid, w, mid);
    words(g, 'Electricity', left, 18);
    g.beginPath(); trace.forEach((v, i) => g.lineTo(w - (trace.length - i) * 2, mid - Math.max(-1, Math.min(1, v)) * h * 0.38)); g.strokeStyle = GREEN; g.lineWidth = 2.5; g.stroke();
    if (still) note('mic', `Electricity: ${Math.abs(place) > 0 && play.on ? 'rising and falling with the sound' : 'only while the membrane moves'}.`);
  });
  const play = listen(box, () => second((s) => 0.7 * Math.sin(TURN * 220 * s)), { changed: (on) => { clearTimeout(busy); if (!on) { disk.set(0); busy = window.setTimeout(() => pic.run(false), 2500); } pic.run(true); } });
  play.button.textContent = 'Listen';
  const disk = slider(box, 'Mic membrane position', [-100, 100, 1], 0, (v) => (v ? `${Math.abs(v)}% ${v > 0 ? 'out' : 'in'}` : 'at rest'), () => {
    if (play.on) { play.button.click(); return; }
    clearTimeout(busy);
    if (still) pic.draw(); else { pic.run(true); busy = window.setTimeout(() => pic.run(false), 4000); }
  });
  note('mic', 'Drag the slider slowly, then quickly. Then hold it still. Or press Listen, and a sound moves the membrane for you, slowed down so you can see it.');
}

// ---- 5: measuring

{
  const c = canvas('measure'), box = controls('measure'), list = byId('numbers');
  /** A wave with a few bumps. */
  const wave = (t: number) => 0.55 * Math.sin(TURN * t) + 0.27 * Math.sin(TURN * 2 * t + 0.6) + 0.15 * Math.sin(TURN * 3 * t + 2);
  const number = (t: number) => Math.round(127.5 + 127.5 * wave(t));
  const pic = picture(c, () => {
    const { g, w, h } = surface(c), pad = 16, n = count.value, y = (v: number) => h - 14 - (v / 255) * (h - 28), at = (i: number) => pad + ((i + 0.5) / n) * (w - 2 * pad), show = (w - 2 * pad) / n > 34;
    curve(g, pad, w - pad, (x) => y(127.5 + 127.5 * wave((x - pad) / (w - 2 * pad))), GREEN);
    for (let i = 0; i < n; i++) { const v = number((i + 0.5) / n); line(g, at(i), h - 8, at(i), y(v), '#ffffff40'); dot(g, at(i), y(v), 5); if (show) words(g, String(v), at(i), y(v) - 12, 'center', '#fff'); }
  });
  const count = slider(box, 'Measurements', [4, 40, 1], 12, String, () => change());
  const change = () => { list.textContent = Array.from({ length: count.value }, (_, i) => number((i + 0.5) / count.value)).join(', '); pic.draw(); };
  change();
}

// ---- 6: sample rate

let voice: Promise<Audio> | undefined;
/** One of our own recordings, evened out as it is for the speech chip, and fetched the first time it is needed. */
const speech = () => (voice ??= loadRecording('i-hunger').then((a) => evenOut(prepare(a, RATE), RATE)).catch((e: unknown) => { voice = undefined; throw e; }));
{
  const c = canvas('rate'), box = controls('rate'), TOP = 12000, heard = new Map<number, Audio>();
  let map: Float32Array[] = [];
  const at = async () => {
    const all = await speech(), to = rate.value;
    if (!heard.has(to)) heard.set(to, atRate(atRate(all, RATE, to), to, RATE).map((v) => v * 0.9));
    return heard.get(to)!;
  };
  const pic = picture(c, () => {
    const { g, w, h } = surface(c), half = rate.value / 2, y = (hz: number) => h - (hz / TOP) * h;
    map.forEach((column, i) => { for (let b = 1; b < column.length; b++) { const hz = (b * RATE) / 2 / column.length; if (hz > TOP || column[b] < 0.25) continue; g.globalAlpha = column[b]; g.fillStyle = hz < half ? GREEN : '#66707a'; const x = Math.round((i * w) / map.length), up = Math.round(y(hz + RATE / 2 / column.length)); g.fillRect(x, up, Math.round(((i + 1) * w) / map.length) - x, Math.round(y(hz)) - up); } });
    g.globalAlpha = 1;
    if (half < TOP) { line(g, 0, y(half), w, y(half), BLUE, 2); words(g, `Nothing above ${whole(half)} Hz`, w - 10, y(half) - 9, 'right', BLUE); }
    words(g, 'High', 10, 18); words(g, 'Low', 10, h - 8);
  });
  const play = listen(box, at, { once: true });
  const rate = choices(box, 'Sample rate', [['44,100: a CD', 44100], ['22,050', 22050], ['8,000: an old phone call', 8000], ['4,000', 4000], ['2,000', 2000]], 44100, () => change());
  const change = () => { note('rate', `The voice, from left to right in time, and from low sounds at the bottom to high ones at the top. ${rate.value === 44100 ? 'At 44,100 measurements a second, all of it is kept.' : 'The gray part is lost.'} The voice is our own actor’s, saying a line from Sinistar.`); pic.draw(); if (play.on) play.again(true); else play.button.click(); };
  note('rate', 'The voice, from left to right in time, and from low sounds at the bottom to high ones at the top. The voice is our own actor’s, saying a line from Sinistar.');
  // The voice is only fetched once the visitor comes near
  new IntersectionObserver((seen, eye) => { if (seen.some((s) => s.isIntersecting)) { eye.disconnect(); void speech().then((a) => { map = pitches(a, 220); pic.draw(); finer?.(); }, () => {}); } }, { rootMargin: '600px' }).observe(c);
}

// ---- 7: too slow

{
  const c = canvas('alias'), box = controls('alias'), SLOW = 8000, SECONDS = 0.0025;
  const pic = picture(c, () => {
    const { g, w, h } = surface(c), mid = h / 2, tall = h * 0.36, hz = pitch.value, at = (x: number) => (x / w) * SECONDS, sample = (k: number) => Math.sin((TURN * hz * k) / SLOW + 0.5);
    line(g, 0, mid, w, mid);
    curve(g, 0, w, (x) => mid - tall * Math.sin(TURN * hz * at(x) + 0.5), PINK, 1.5);
    curve(g, 0, w, (x) => mid - tall * smooth(sample, at(x) * SLOW), GREEN, 3);
    for (let k = 0; k <= SECONDS * SLOW; k++) dot(g, (k / SLOW / SECONDS) * w, mid - tall * sample(k), 5);
  });
  const play = listen(box, () => second((s) => 0.5 * Math.sin(TURN * folded(pitch.value, SLOW) * s)));
  const pitch = slider(box, 'The real pitch', [200, 7850, 150], 1100, (v) => `${whole(v)} Hz`, () => change());
  const change = () => { const real = pitch.value, now = folded(real, SLOW); note('alias', real < SLOW / 2 ? `Real sound: ${whole(real)} Hz. The numbers say: ${whole(now)} Hz. So far, so good. Keep going up, past 4,000.` : `Pink, the real sound: ${whole(real)} Hz. Green, what the numbers say: ${whole(now)} Hz. Both go through every dot, so the computer can’t tell.`); pic.draw(); play.again(); };
  change();
}

// ---- 8: bits

let finer: (() => void) | undefined;
{
  const c = canvas('bits'), box = controls('bits');
  let part: Float32Array | undefined;
  const pic = picture(c, () => {
    const { g, w, h } = surface(c), n = bits.value, y = (v: number) => h / 2 - v * h * 0.44, levels = 2 ** n;
    if (levels <= 32) for (let i = 0; i < levels; i++) line(g, 0, y((i / (levels - 1)) * 2 - 1), w, y((i / (levels - 1)) * 2 - 1), '#ffffff24');
    if (!part) return;
    const sound = part, k = (x: number) => (x / w) * (sound.length - 65) + 32, own = (i: number) => sound[Math.max(0, Math.min(sound.length - 1, i))];
    curve(g, 0, w, (x) => y(smooth(own, k(x), 8)), PINK, 1.5);
    const each = w / (sound.length - 65);
    for (let i = 32; i < sound.length - 32; i++) dot(g, (i - 32) * each, y(round(sound[i], n)), 3.2, GREEN);
  });
  const play = listen(box, async () => (await speech()).map((v) => round(v, bits.value) * 0.55), { once: true });
  const bits = slider(box, 'Bits in each number', [1, 16, 1], 4, String, () => change());
  const change = () => { const n = bits.value; note('bits', `${n} ${n === 1 ? 'bit gives' : 'bits give'} ${whole(2 ** n)} levels. ${n === 8 ? 'That’s what these arcade games had.' : n === 16 ? 'That’s what a CD has.' : n < 8 ? 'Pink: the real wave. Green: the nearest level each measurement could have.' : 'The rounding is getting too small to hear.'}`); pic.draw(); play.again(); };
  finer = () => void speech().then((a) => {
    // The loudest moment, where there is the most to see
    let top = 0;
    for (let i = 0; i < a.length; i++) if (Math.abs(a[i]) > Math.abs(a[top])) top = i;
    part = atRate(a.subarray(Math.max(0, top - 700), top + 700), RATE, 6000);
    pic.draw();
  }, () => {});
  change();
}

// ---- 9: no stairs

{
  const c = canvas('stairs'), box = controls('stairs'), SLOW = 8000, SECONDS = 0.0025;
  const pic = picture(c, () => {
    const { g, w, h } = surface(c), mid = h / 2, tall = h * 0.36, at = (x: number) => (x / w) * SECONDS * SLOW, sample = (k: number) => Math.sin((TURN * pitch.value * k) / SLOW + 0.5);
    line(g, 0, mid, w, mid);
    curve(g, 0, w, view.value ? (x) => mid - tall * sample(Math.floor(at(x) + 1e-6)) : (x) => mid - tall * smooth(sample, at(x)), GREEN, 3);
    for (let k = 0; k <= SECONDS * SLOW; k++) dot(g, (k / SLOW / SECONDS) * w, mid - tall * sample(k), 5);
  });
  const play = listen(box, () => second((s) => 0.5 * Math.sin(TURN * pitch.value * (view.value ? Math.floor(s * SLOW + 1e-6) / SLOW : s))));
  const view = choices(box, 'What comes out', [['Stairs', true], ['Smooth', false]], true, () => change());
  const pitch = slider(box, 'Pitch', [300, 3500, 100], 1000, (v) => `${whole(v)} Hz`, () => change());
  const change = () => { note('stairs', view.value ? 'Before the filter. Hear that thin, high whistle on top? That’s the corners. Now try Smooth.' : 'After the filter. The corners are gone, and the curve still goes through every dot. Slide the pitch up: it stays smooth, even with only two or three dots for each wave.'); pic.draw(); play.again(); };
  change();
}

// ---- 10: speaker

{
  const c = canvas('speaker'), box = controls('speaker');
  let from = 0, settled = 0;
  const pic = picture(c, (t) => {
    const { g, w, h } = surface(c), x = 84, on = play.on;
    // The cone eases to where the electricity holds it, and the air around it settles
    from += (push.value - from) * 0.25;
    const swing = (d: number) => (on ? 10 * Math.sin(TURN * (t * 0.9 - d / 170)) : 0), moved = on ? swing(0) : (from / 100) * 14;
    air(g, x + 34, w, 0, h, swing);
    g.fillStyle = '#06030f'; g.fillRect(0, 0, x + 32 + moved, h);
    driver(g, x, h / 2, h * 0.8, moved, 30);
  });
  const play = listen(box, () => second((s) => 0.7 * Math.sin(TURN * 220 * s)), { changed: (on) => { pic.run(on); if (!on) pic.draw(); } });
  const push = slider(box, 'Electricity', [-100, 100, 1], 0, (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)}%` : 'none'), () => {
    if (play.on) play.button.click();
    clearTimeout(settled);
    if (still) { from = push.value; pic.draw(); } else { pic.run(true); settled = window.setTimeout(() => pic.run(false), 900); }
  });
  note('speaker', 'Slide it and hold. The cone stays pushed out, and there’s no sound. Now press Listen to send it a wave.');
}

// ---- 11: wires

{
  const box = controls('wire'), out = byId('volts');
  const STEPS = [0.01, 0.1, 0.5, 1, 2, 5, 10, 20, 50, 100];
  const watts = slider(box, 'Power into the speaker', [0, STEPS.length - 1, 1], 3, (i) => `${STEPS[i]} ${STEPS[i] === 1 ? 'watt' : 'watts'}`, () => change());
  const change = () => { const { volts, amps } = power(STEPS[watts.value]); out.innerHTML = `<b>${volts < 1 ? volts.toFixed(2) : volts.toFixed(1)} volts</b> of push, and <b>${amps < 1 ? amps.toFixed(2) : amps.toFixed(1)} amps</b> of flow`; };
  change();
}

// The controls above a stop are in place only now, so go to the one in the address again
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
