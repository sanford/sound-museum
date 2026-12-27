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
