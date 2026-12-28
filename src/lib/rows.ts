import { nextRise } from './audio.ts';
import { haze } from './logo-bars.ts';
import { trackPitch } from './pitch.ts';
import { drawPeaks, type Peaks } from './scope.ts';

/** A sound as rows of bars, like the museum's logo. The wave you hear is in front, and the waves from just before stand behind it. */

/** How much sound one row holds, and how far apart the rows are, in samples, and its loudest point. */
export interface Plan { wide: number; gap: number; most: number }

/** Every row of a sound holds the same length of time, so that a higher note really does have narrower waves. */
export function planRows(audio: Float32Array, rate: number): Plan {
  const heard = trackPitch(audio, rate, 0, audio.length, 60).map((p) => p.hz).sort((a, b) => a - b);
  // About four and a half waves of its middle pitch. Noise has no pitch, so it gets a set length
  const wide = heard.length > 8 ? Math.min(0.045, Math.max(0.004, 4.5 / heard[heard.length >> 1])) : 0.012;
  let most = 0.01;
  for (const v of audio) most = Math.max(most, Math.abs(v));
  return { most, wide: Math.min(audio.length, wide * rate), gap: Math.max(1, Math.min(0.1 * rate, audio.length / 14)) };
}

/** One row. Each bar is the farthest the wave gets from the middle in its slice of time, so that no wave is averaged away. */
export function rowBars(audio: Float32Array, from: number, wide: number, count: number) {
  return Array.from({ length: count }, (_, b) => {
    let far = 0;
    for (let i = Math.floor(from + (b * wide) / count); i < Math.min(audio.length, from + ((b + 1) * wide) / count); i++) if (Math.abs(audio[i]) > Math.abs(far)) far = audio[i];
    return far;
  });
}

const DEEP = 6, SHRINK = 0.78;
/** Room along the bottom for the slim picture of the whole sound. */
export const STRIP = 48;

let kept: { audio?: Float32Array; key: string; rows: Map<number, number[]> } = { key: '', rows: new Map() };

/** Draw the rows as they are at one moment, above a slim picture of the whole sound. Before it starts, the rows are spread through all of it. */
export function drawRows(c: HTMLCanvasElement, audio: Float32Array, plan: Plan, peaks: Peaks, at: number, resting: boolean, smooth: boolean) {
  drawPeaks(c, peaks, resting ? -1 : at / audio.length, false, undefined, false, STRIP);
  const g = c.getContext('2d')!, w = c.clientWidth, h = c.clientHeight - STRIP - 4;
  const count = Math.max(24, Math.min(64, Math.round(w / 12))), step = w / count, tall = h * 0.36;
  const gap = resting ? audio.length / (DEEP + 2) : plan.gap, key = `${count} ${gap} ${plan.wide}`;
  if (kept.audio !== audio || kept.key !== key) kept = { audio, key, rows: new Map() };
  const row = (n: number) => {
    let bars = kept.rows.get(n);
    if (!bars) {
      // Start on a wave's way up, so that the waves line up from row to row
      const from = n * gap, rise = nextRise(audio, from, plan.wide);
      kept.rows.set(n, bars = rowBars(audio, rise < 0 ? from : rise, plan.wide, count));
    }
    return bars;
  };
  const now = resting ? DEEP : at / gap, first = Math.floor(now);
  // The farthest first. Each new row dims all of those behind it a little more, like haze
  for (let n = Math.max(0, first - DEEP); n <= first; n++) {
    const d = smooth && !resting ? now - n : first - n, size = SHRINK ** d, y = h - tall - (1 - size) * (h - tall) * 1.15;
    const seen = n === first && first && smooth && !resting ? Math.min(1, d * 4) : Math.min(1, DEEP + 1 - d);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = `rgb(0 0 0 / ${0.2 * seen})`;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = haze(d * 0.8, seen);
    row(n).forEach((v, b) => {
      const high = Math.max(1.5, (Math.abs(v) / plan.most) * tall * size);
      g.fillRect(w / 2 + (b * step - w / 2) * size, v >= 0 ? y - high : y, step * 0.8 * size, high);
    });
  }
}
