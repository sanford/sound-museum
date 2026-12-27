import type { DacStream } from '../engines/types.ts';

/**
 * Turn DAC writes into audio. Each output sample is the average DAC level over its time
 * slot, which tames aliasing. A gentle high-pass then removes any steady level, and the result is
 * normalized to just under full scale. To compare the loudness of several sounds, give them all the
 * same `peak` as the level to call full.
 *
 * On the real board (Williams D8224 logic diagram) capacitors do that job: 10 and 1 µF before the amplifier, and
 * 800 µF into the 8 ohm speaker, which alone cuts off at about 25 Hz. Ours is lower, to keep the waves closer to what
 * the program makes. The board's output also rests wherever the last sound left it, so the start of a sound depends
 * on the one before. Here every sound starts from its own middle, as if it had been playing already.
 */
export function streamToAudio(s: DacStream, clock: number, rate: number, peak = 0): Float32Array<ArrayBuffer> {
  if (!s.times.length) return new Float32Array(1);
  const start = s.times[0];
  const step = clock / rate;
  const long = Math.max(1, Math.ceil((s.length - start) / step));
  const out = new Float32Array(long + Math.round(rate * 0.02));
  const highPass = 1 - Math.exp((-2 * Math.PI * 10) / rate);
  let next = 0;
  let level = s.values[0];
  for (let i = 0; i < long; i++) {
    let t = start + i * step;
    const slotEnd = t + step;
    let sum = 0;
    while (next < s.times.length && s.times[next] < slotEnd) {
      sum += level * (s.times[next] - t);
      t = s.times[next];
      level = s.values[next++];
    }
    sum += level * (slotEnd - t);
    out[i] = sum / step;
  }
  const opening = Math.min(long, Math.round(rate * 0.05));
  let middle = 0;
  let most = 0;
  for (let i = 0; i < opening; i++) { middle += out[i] / opening; if (i) most = Math.max(most, Math.abs(out[i] - out[i - 1])); }
  // Starting there must not add a click: the first step is never bigger than the steps the sound makes itself
  middle = Math.max(out[0] - most, Math.min(out[0] + most, middle));
  for (let i = 0; i < long; i++) {
    middle += (out[i] - middle) * highPass;
    out[i] -= middle;
  }
  // Once the program is over, ease back to the middle from the level it left
  const ease = Math.round(rate * 0.005), last = s.values[s.values.length - 1] - middle;
  for (let i = 0; i < ease; i++) out[long + i] = last * (0.5 + 0.5 * Math.cos((Math.PI * (i + 1)) / ease));
  if (!peak) for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak) for (let i = 0; i < out.length; i++) out[i] *= 0.95 / peak;
  return out;
}

/** What a program sounds like. Its volume is evened out, unless it chose how loud to be itself. */
export const programAudio = ({ stream, loud }: { stream: DacStream; loud?: boolean }, clock: number, rate: number) =>
  streamToAudio(stream, clock, rate, loud ? Math.max(128, peakOf(stream, clock, rate)) : 0);

/** The highest level a sound reaches, on the scale `streamToAudio` takes as its `peak`. */
export function peakOf(s: DacStream, clock: number, rate: number): number {
  return streamToAudio(s, clock, rate, 0.95).reduce((most, v) => Math.max(most, Math.abs(v)), 0);
}

/**
 * The next moment at which the wave crosses zero on its way up, or -1 if there is none within `within` samples.
 * Two waves joined at such moments run on from each other without a click.
 */
export function nextRise(audio: Float32Array, from: number, within = Infinity): number {
  const end = Math.min(audio.length, from + within);
  for (let i = Math.max(1, Math.ceil(from) + 1); i < end; i++) {
    const a = audio[i - 1], b = audio[i];
    if (a < 0 && b >= 0) return i - 1 + a / (a - b);
  }
  return -1;
}

/**
 * Where to loop a part of a sound: from its first upward zero crossing to its last, so that it holds whole waves
 * and joins up without a click. A part with no whole wave in it loops as it is.
 */
export function loopPoints(audio: Float32Array, from: number, to: number): [from: number, to: number] {
  const first = nextRise(audio, from, to - from);
  let last = -1;
  for (let i = Math.min(audio.length - 1, Math.floor(to)); first >= 0 && i > first + 2; i--) {
    const a = audio[i - 1], b = audio[i];
    if (a < 0 && b >= 0) { last = i - 1 + a / (a - b); break; }
  }
  return last > first ? [first, last] : [from, to];
}

/** 16-bit mono PCM. */
export function encodeWav(audio: Float32Array, rate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + audio.length * 2);
  const d = new DataView(buf);
  const text = (at: number, s: string) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); d.setUint32(4, 36 + audio.length * 2, true); text(8, 'WAVEfmt ');
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
  text(36, 'data'); d.setUint32(40, audio.length * 2, true);
  audio.forEach((v, i) => d.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true));
  return buf;
}
