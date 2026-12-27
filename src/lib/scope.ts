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

export function measurePeaks(audio: Float32Array, width: number): Peaks {
  const w = Math.max(1, width);
  return Array.from({ length: w }, (_, x) => {
    let lo = 1, hi = -1;
    const to = Math.max(Math.floor((x * audio.length) / w) + 1, Math.floor(((x + 1) * audio.length) / w));
    for (let i = Math.floor((x * audio.length) / w); i < to && i < audio.length; i++) {
      lo = Math.min(lo, audio[i]);
      hi = Math.max(hi, audio[i]);
    }
    return lo > hi ? [0, 0] : [lo, hi];
  });
}

/** Draw the wave, with the part already played (up to `done`, from 0 to 1) in orange. */
export function drawPeaks(c: HTMLCanvasElement, peaks: Peaks, done = -1) {
  const { g, w, h } = surface(c);
  peaks.forEach(([lo, hi], x) => {
    g.fillStyle = x <= done * w ? '#ff5000' : '#78dc00';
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

/** A few moments of a sound, close enough to see each push of the speaker: its first ones, or the loudest scaled to fit. */
export function drawClose(c: HTMLCanvasElement, stream: { times: number[]; values: number[] }, ticks: number, loudest = false, before?: { times: number[]; values: number[] }) {
  const { g, w, h } = surface(c);
  const { times, values } = stream;
  let first = 0, low = 0, high = 255;
  if (loudest) {
    const top = values.reduce((best, v, i) => (v > values[best] ? i : best), 0);
    first = Math.max(0, times.findIndex((t) => t >= times[top] - ticks / 2));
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
  if (before) line(before, '#5f6d73');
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
