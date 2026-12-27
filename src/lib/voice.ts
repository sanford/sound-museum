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
  return prepare(out, rate);
}

/** Cut the silence off both ends, then bring the loudest point to full volume. */
export function prepare(sound: Float32Array, rate: number): Float32Array<ArrayBuffer> {
  let mean = 0;
  for (const v of sound) mean += v / sound.length;
  const clip = trim(Float32Array.from(sound, (v) => v - mean), rate);
  let peak = 0;
  for (const v of clip) peak = Math.max(peak, Math.abs(v));
  return peak ? clip.map((v) => v / peak) : new Float32Array(0);
}

/**
 * Find where the voice starts and stops. The quietest moments show how noisy the room is, and
 * anything not clearly louder counts as silence. So does a sound too short to be a voice, such
 * as the click of a mouse.
 */
function trim(sound: Float32Array<ArrayBuffer>, rate: number): Float32Array<ArrayBuffer> {
  const size = Math.round(rate / 100);
  const loud = Array.from({ length: Math.ceil(sound.length / size) }, (_, i) => {
    const part = sound.subarray(i * size, (i + 1) * size);
    return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length);
  });
  const sorted = [...loud].sort((x, y) => x - y);
  const room = sorted[Math.floor(sorted.length / 10)];
  const voice = sorted[Math.floor(sorted.length * 0.95)]; // not the very loudest, which may be a click
  const limit = Math.min(voice * 0.15, Math.max(voice * 0.03, room * 2.5));

  let first = -1, last = -1, from = -1;
  for (let i = 0; i <= loud.length; i++) {
    if (i < loud.length && loud[i] > limit) { if (from < 0) from = i; continue; }
    if (from >= 0 && i - from >= 5) { if (first < 0) first = from; last = i; }
    from = -1;
  }
  if (first < 0) return sound; // only very short sounds, so keep them all
  // Leave a little room, so soft consonants at the edges survive.
  const start = Math.max(0, first - 4) * size;
  const end = Math.min(sound.length, (last + 8) * size);
  const fade = rate / 200;
  return sound.slice(start, end).map((v, i, all) => v * Math.min(1, i / fade, (all.length - 1 - i) / fade));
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

/**
 * Even out a voice before it goes into the chip, as a studio would: lift the soft parts, hold back
 * the loud ones, and round off the sharpest peaks. A voice with one big spike in it would
 * otherwise be mostly too quiet for the chip to follow well. These settings bring our recordings to
 * about the same evenness as Sinistar's own speech.
 */
export function evenOut(sound: Float32Array, rate: number, strength = 0.6, peaks = 1.5): Float32Array<ArrayBuffer> {
  // How loud the voice is around each moment, as a running average over 40 ms.
  const half = Math.round(rate * 0.02);
  const power = new Float64Array(sound.length + 1);
  sound.forEach((v, i) => { power[i + 1] = power[i] + v * v; });
  const loud = Float32Array.from(sound, (_, i) => {
    const from = Math.max(0, i - half), to = Math.min(sound.length, i + half);
    return Math.sqrt((power[to] - power[from]) / (to - from));
  });
  const loudest = loud.reduce((most, v) => Math.max(most, v), 0);
  if (!loudest) return Float32Array.from(sound);
  // Below a twentieth of the loudest it is room noise or a fading breath, so don't lift that further.
  const even = sound.map((v, i) => v / loudest * (loudest / Math.max(loud[i], loudest / 20)) ** strength);
  const round = Float32Array.from(even, (v) => Math.tanh(v / peaks));
  const top = round.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  return round.map((v) => v / top);
}
