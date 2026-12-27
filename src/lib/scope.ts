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

/** Draw the wave, with the part already played (up to `done`, from 0 to 1) in orange. Another wave can go faintly behind it. */
export function drawPeaks(c: HTMLCanvasElement, peaks: Peaks, done = -1, dim = false, behind?: Peaks) {
  const { g, w, h } = surface(c);
  g.fillStyle = BEFORE;
  behind?.forEach(([lo, hi], x) => g.fillRect(x, (h / 2) * (1 - hi), 1, Math.max(1, ((hi - lo) * h) / 2)));
  peaks.forEach(([lo, hi], x) => {
    g.fillStyle = x <= done * w ? (dim ? '#7a2a06' : '#ff5000') : dim ? '#2c5200' : '#78dc00';
    g.fillRect(x, (h / 2) * (1 - hi), 1, Math.max(1, ((hi - lo) * h) / 2));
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
    g.fillStyle = bits[i] ? '#5d8cff' : '#ff5000';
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

/** Pitch over time, high at the top. A pitch of 0 is a pause. Each octave takes the same height, as it does to the ear. */
export function drawPitch(c: HTMLCanvasElement, notes: [hz: number, ticks: number][], done = -1) {
  const { g, w, h } = surface(c);
  const total = notes.reduce((sum, [, ticks]) => sum + ticks, 0);
  const pitches = notes.map(([hz]) => Math.log2(hz));
  const heard = pitches.filter(Number.isFinite);
  const low = heard.reduce((a, b) => Math.min(a, b), Infinity) - 0.25, high = heard.reduce((a, b) => Math.max(a, b), -Infinity) + 0.25;
  let x = 0;
  notes.forEach(([, ticks], i) => {
    const wide = (ticks / total) * w;
    g.fillStyle = x <= done * w ? '#ff5000' : '#78dc00';
    if (notes[i][0]) g.fillRect(x, 8 + (h - 16) * (1 - (pitches[i] - low) / (high - low)) - 2, Math.max(1, wide), 4);
    x += wide;
  });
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
