/** Vowels, as the three frequencies in Hz where the throat and mouth ring the most. */
const VOWELS = { ah: [730, 1090, 2440], ee: [270, 2290, 3010], oh: [500, 850, 2400], oo: [300, 870, 2240], eh: [530, 1840, 2480] };
const LINE: [vowel: keyof typeof VOWELS, seconds: number, pitch: number][] = [
  ['ah', 0.22, 95], ['ee', 0.3, 120], ['ah', 0.18, 105], ['oh', 0.32, 88], ['eh', 0.2, 110], ['oo', 0.45, 74],
];

/**
 * A robot voice made only from math: a buzz, like the one your vocal cords make, sent through
 * three filters that ring at the frequencies of each vowel. No recording was used.
 */
export function robotVoice(rate: number): Float32Array<ArrayBuffer> {
  const total = LINE.reduce((sum, [, seconds]) => sum + seconds, 0);
  const out = new Float32Array(Math.ceil(total * rate));
  const ring = [0, 1, 2].map(() => [0, 0]);
  const now = [...VOWELS[LINE[0][0]]];
  let pitch = LINE[0][2];
  let phase = 0;
  let at = 0;
  let left = LINE[0][1] * rate;
  for (let i = 0; i < out.length; i++) {
    if (left-- <= 0 && at < LINE.length - 1) left += LINE[++at][1] * rate;
    const glide = 1 - Math.exp(-1 / (0.03 * rate)); // slide between vowels, as a mouth does
    pitch += (LINE[at][2] - pitch) * glide;
    phase += pitch / rate;
    const click = phase >= 1 ? 1 : 0;
    phase %= 1;
    let sum = 0;
    ring.forEach((y, f) => {
      now[f] += (VOWELS[LINE[at][0]][f] - now[f]) * glide;
      const r = Math.exp((-Math.PI * (60 + 40 * f)) / rate);
      const next = click * [1, 0.6, 0.3][f] + 2 * r * Math.cos((2 * Math.PI * now[f]) / rate) * y[0] - r * r * y[1];
      y[1] = y[0];
      y[0] = next;
      sum += next * Math.sin((2 * Math.PI * now[f]) / rate);
    });
    out[i] = sum * Math.min(1, i / (0.02 * rate), (out.length - i) / (0.08 * rate));
  }
  return prepare(out);
}

/** Cut the silence off both ends and bring the loudest point to full volume. */
export function prepare(sound: Float32Array): Float32Array<ArrayBuffer> {
  let mean = 0;
  for (const v of sound) mean += v / sound.length;
  let peak = 0;
  for (const v of sound) peak = Math.max(peak, Math.abs(v - mean));
  if (!peak) return new Float32Array(0);
  let first = 0, last = sound.length - 1;
  while (Math.abs(sound[first] - mean) < peak * 0.04) first++;
  while (Math.abs(sound[last] - mean) < peak * 0.04) last--;
  const margin = Math.round(sound.length * 0.01);
  return Float32Array.from(sound.subarray(Math.max(0, first - margin), last + margin), (v) => (v - mean) / peak);
}

/** Change the sample rate by averaging the samples that fall in each new one, which also softens what won't fit. */
export function resample(sound: Float32Array, from: number, to: number): Float32Array<ArrayBuffer> {
  const step = from / to;
  return Float32Array.from({ length: Math.floor(sound.length / step) }, (_, i) => {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let k = start; k < end; k++) sum += sound[k] ?? 0;
    return sum / (end - start);
  });
}
