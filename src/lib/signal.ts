/** The math behind the primer: measuring a wave, and getting it back. */
type Audio = Float32Array<ArrayBuffer>;

const sinc = (x: number) => (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
/** Fades the far neighbors out, `half` samples each way. */
const taper = (x: number, half: number) => (Math.abs(x) >= half ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * x) / half));

/** The one smooth curve through the samples that has nothing in it faster than half the sample rate. `t` counts samples. */
export function smooth(sample: (k: number) => number, t: number, half = 32): number {
  let sum = 0;
  for (let k = Math.ceil(t - half); k <= t + half; k++) sum += sample(k) * sinc(t - k) * taper(t - k, half);
  return sum;
}

/** Measure a sound again at another rate, first taking out whatever is too fast for it. */
export function atRate(audio: Float32Array, from: number, to: number): Audio {
  const out = new Float32Array(Math.round((audio.length * to) / from)), cut = Math.min(1, to / from), half = 24 / cut;
  for (let i = 0; i < out.length; i++) {
    const t = (i * from) / to;
    let sum = 0;
    for (let k = Math.max(0, Math.ceil(t - half)); k <= Math.min(audio.length - 1, t + half); k++) sum += audio[k] * cut * sinc(cut * (t - k)) * taper(t - k, half);
    out[i] = sum;
  }
  return out;
}

/** The pitch that measurements of a tone describe. Past half the rate, it folds back down. */
export const folded = (hz: number, rate: number) => Math.abs(hz - rate * Math.round(hz / rate));

/** Round a level, from -1 to 1, to the nearest one that a number of so many bits can hold. */
export function round(level: number, bits: number): number {
  const steps = 2 ** bits - 1;
  return (Math.round(((Math.max(-1, Math.min(1, level)) + 1) / 2) * steps) / steps) * 2 - 1;
}

/** Smooth waves stacked up into a square one: the first, a third of its size at three times the speed, and so on. */
export const stacked = (turns: number, count: number) => {
  let sum = 0;
  for (let n = 1; n <= 2 * count - 1; n += 2) sum += Math.sin(2 * Math.PI * turns * n) / n;
  return (sum * 4) / Math.PI;
};

/** How much of each pitch there is, moment by moment, from 0 to 1. Each column covers `size / 2` steps from 0 to half the rate. */
export function pitches(audio: Float32Array, columns: number, size = 512): Float32Array[] {
  let most = 1e-9;
  const all = Array.from({ length: columns }, (_, c) => {
    const at = Math.round(((c + 0.5) / columns) * audio.length - size / 2), re = new Float32Array(size), im = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      let j = 0;
      for (let b = 1, v = i; b < size; b <<= 1, v >>= 1) j = (j << 1) | (v & 1);
      re[j] = (audio[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    }
    for (let n = 2; n <= size; n *= 2) for (let s = 0; s < size; s += n) for (let k = 0; k < n / 2; k++) {
      const a = (-2 * Math.PI * k) / n, x = s + k, y = x + n / 2, r = re[y] * Math.cos(a) - im[y] * Math.sin(a), m = re[y] * Math.sin(a) + im[y] * Math.cos(a);
      re[y] = re[x] - r; im[y] = im[x] - m; re[x] += r; im[x] += m;
    }
    const out = new Float32Array(size / 2);
    for (let i = 0; i < size / 2; i++) most = Math.max(most, out[i] = Math.hypot(re[i], im[i]));
    return out;
  });
  return all.map((column) => column.map((v) => Math.max(0, 1 + Math.log10(Math.max(1e-9, v / most)) / 3)));
}

/** Volts and amps for so many watts into a speaker of so many ohms. */
export const power = (watts: number, ohms = 8) => ({ volts: Math.sqrt(watts * ohms), amps: Math.sqrt(watts / ohms) });
