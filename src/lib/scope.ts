/** The lowest and highest point of the sound in each column of the display. */
export type Peaks = [low: number, high: number][];

/** Size a canvas for the screen it is on, and clear it. */
export function surface(c: HTMLCanvasElement) {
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

const BLOCK = 256;
const summaries = new WeakMap<Float32Array, { low: Float32Array; high: Float32Array }>();
/** The lowest and highest point of every 256 samples, worked out once for each sound, so that zooming stays quick. */
function summary(audio: Float32Array) {
  let s = summaries.get(audio);
  if (s) return s;
  const n = Math.ceil(audio.length / BLOCK);
  s = { low: new Float32Array(n).fill(1), high: new Float32Array(n).fill(-1) };
  for (let i = 0; i < audio.length; i++) {
    const b = Math.floor(i / BLOCK);
    if (audio[i] < s.low[b]) s.low[b] = audio[i];
    if (audio[i] > s.high[b]) s.high[b] = audio[i];
  }
  summaries.set(audio, s);
  return s;
}

/** Measure a sound, or the part of it between two samples. */
export function measurePeaks(audio: Float32Array, width: number, from = 0, to = audio.length): Peaks {
  const w = Math.max(1, width);
  const { low, high } = summary(audio);
  const edge = (x: number) => Math.floor(from + (x * (to - from)) / w);
  return Array.from({ length: w }, (_, x) => {
    let lo = 1, hi = -1;
    // Start from the sample before, so that a jump draws as one unbroken line
    const start = Math.max(0, edge(x) - 1), end = Math.min(audio.length, Math.max(edge(x) + 1, edge(x + 1)));
    for (let i = start; i < end;) {
      const whole = i % BLOCK === 0 && i + BLOCK <= end;
      lo = Math.min(lo, whole ? low[i / BLOCK] : audio[i]);
      hi = Math.max(hi, whole ? high[i / BLOCK] : audio[i]);
      i += whole ? BLOCK : 1;
    }
    return lo > hi ? [0, 0] : [lo, hi];
  });
}

/** The wave to compare with. Pink stands out most from the green, for color-blind eyes too. */
const BEFORE = '#ff5cd6';

/** Draw the wave, with the part already played (up to `done`, from 0 to 1) in blue. Another wave can go behind it, or in a strip of its own above it. */
export function drawPeaks(c: HTMLCanvasElement, peaks: Peaks, done = -1, dim = false, other?: Peaks, above = false, low = 0) {
  const { g, w, h } = surface(c);
  // `low` keeps the wave to a strip of that height along the bottom
  const strip = low ? h - low : other && above ? h * 0.32 : 0;
  const bar = ([lo, hi]: Peaks[number], x: number, top: number, tall: number) => g.fillRect(x, top + (tall / 2) * (1 - hi), 1, Math.max(1, ((hi - lo) * tall) / 2));
  g.fillStyle = BEFORE;
  other?.forEach((p, x) => bar(p, x, 0, strip ? strip - 8 : h));
  peaks.forEach((p, x) => {
    g.fillStyle = x <= done * w ? (dim ? '#3f7fa8' : '#6cc5ff') : dim ? '#478200' : '#78dc00';
    bar(p, x, strip, h - strip);
  });
}

/** The speech chip at work: the wave it draws, above the bits that draw it. A 0 goes up and a 1 goes down. */
export function drawBits(c: HTMLCanvasElement, bits: ArrayLike<number>, wave: number[]) {
  const { g, w, h } = surface(c);
  if (!bits.length || !wave.length) return;
  const step = w / bits.length;
  const low = Math.min(...wave), range = Math.max(8, Math.max(...wave) - low);
  const y = (v: number) => (h - 34) * (1 - (v - low) / range) + 8;
  g.strokeStyle = '#78dc00';
  g.lineWidth = 2;
  g.beginPath();
  wave.forEach((v, i) => { g.lineTo(i * step, y(v)); g.lineTo((i + 1) * step, y(v)); });
  g.stroke();
  for (let i = 0; i < bits.length; i++) {
    g.fillStyle = bits[i] ? '#5d8cff' : '#ffab40';
    g.fillRect(i * step + 1, bits[i] ? h - 11 : h - 20, Math.max(1, step - 2), 9);
  }
}

/** Which push a close look starts from: the first one, or one just before the loudest. */
export function closeStart({ times, values }: { times: number[]; values: number[] }, ticks: number, loudest = false) {
  if (!loudest) return 0;
  const top = values.reduce((best, v, i) => (v > values[best] ? i : best), 0);
  return Math.max(0, times.findIndex((t) => t >= times[top] - ticks / 2));
}

/** A few moments of a sound, close enough to see each push of the speaker: its first ones, or the loudest scaled to fit. */
export function drawClose(c: HTMLCanvasElement, stream: { times: number[]; values: number[] }, ticks: number, loudest = false, before?: { times: number[]; values: number[] }) {
  const { g, w, h } = surface(c);
  const { times, values } = stream;
  const first = closeStart(stream, ticks, loudest);
  let low = 0, high = 255;
  if (loudest) {
    const near = values.filter((_, i) => i >= first && times[i] <= times[first] + ticks);
    low = Math.min(...near);
    high = Math.max(...near, low + 1);
  }
  const y = (v: number) => h - 10 - ((v - low) / (high - low)) * (h - 20);
  const line = ({ times, values }: { times: number[]; values: number[] }, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    let last = values[first] ?? 128;
    for (let i = first; i < times.length; i++) {
      const x = ((times[i] - times[first]) / ticks) * w;
      g.lineTo(Math.min(x, w), y(last));
      if (x > w) break;
      last = values[i];
      g.lineTo(x, y(last));
    }
    g.lineTo(w, y(last));
    g.stroke();
  };
  if (before) line(before, BEFORE);
  line(stream, '#78dc00');
}

/** Fit a list of pitches to the sound it describes. The recording runs on a little after the last wave, so that part is a pause. */
export function fitPitches(notes: [hz: number, ticks: number][], stream: { times: number[]; length: number }, clock: number, seconds: number): [hz: number, ticks: number][] {
  const total = notes.reduce((sum, [, ticks]) => sum + ticks, 0);
  const sounding = (stream.length - (stream.times[0] ?? 0)) / clock;
  return [...notes, [0, total * Math.max(0, seconds / sounding - 1)]];
}

/** Known pitches drawn over the wave they belong to, high at the top. Each octave takes the same height, as it does to the ear.
 *  The list fills the whole sound, and `from` and `to` say which part of it is on show, from 0 to 1. A pitch of 0 is a pause. */
export function drawPitchSteps(c: HTMLCanvasElement, notes: [hz: number, ticks: number][], from = 0, to = 1) {
  const g = c.getContext('2d')!;
  const w = c.clientWidth, h = c.clientHeight;
  const total = notes.reduce((sum, [, ticks]) => sum + ticks, 0);
  let low = Infinity, high = -Infinity;
  for (const [hz] of notes) if (hz) { low = Math.min(low, Math.log2(hz)); high = Math.max(high, Math.log2(hz)); }
  low -= 0.25; high += 0.25;
  let at = 0;
  for (const [hz, ticks] of notes) {
    const left = ((at / total - from) / (to - from)) * w;
    at += ticks;
    const right = ((at / total - from) / (to - from)) * w;
    if (!hz || right < 0 || left > w) continue;
    const y = 8 + (h - 16) * (1 - (Math.log2(hz) - low) / (high - low)), wide = Math.max(1, right - left);
    // A dark edge keeps the line clear of the wave
    g.fillStyle = 'rgb(0 0 0 / .6)';
    g.fillRect(left, y - 3.5, wide, 7);
    g.fillStyle = '#fff';
    g.fillRect(left, y - 1.5, wide, 3);
  }
}

const LINES = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
/** Pitch drawn over a waveform. `points` run across from 0 to 1, and `range` is the lowest and highest pitch to fit in. */
export function drawPitchLine(c: HTMLCanvasElement, points: { x: number; hz: number }[], range: [low: number, high: number]) {
  const g = c.getContext('2d')!;
  const w = c.clientWidth, h = c.clientHeight;
  const low = Math.log2(range[0]) - 0.4, high = Math.log2(range[1]) + 0.4;
  const y = (hz: number) => 6 + (h - 20) * (1 - (Math.log2(hz) - low) / (high - low));
  g.font = '12px system-ui, sans-serif';
  g.lineWidth = 1;
  let last = Infinity;
  for (const hz of LINES) {
    if (y(hz) < 14 || y(hz) > h - 12 || last - y(hz) < 22) continue;
    last = y(hz);
    g.strokeStyle = 'rgb(255 255 255 / .18)';
    g.beginPath(); g.moveTo(0, last); g.lineTo(w, last); g.stroke();
    g.fillStyle = '#9fb0b5';
    g.fillText(`${hz.toLocaleString('en-US')} waves a second`, 4, last - 4);
  }
  g.fillStyle = '#fff';
  for (const { x, hz } of points) if (x >= 0 && x <= 1) g.fillRect(x * w - 1.5, y(hz) - 1.5, 3, 3);
}
