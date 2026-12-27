import type { DacStream } from '../engines/types.ts';

/**
 * Turn DAC writes into audio. Each output sample is the average DAC level over its time
 * slot, which tames aliasing. A gentle high-pass then removes the DC offset (the job of the
 * coupling capacitor in a real amplifier), and the result is normalized to just under full scale.
 */
export function streamToAudio(s: DacStream, clock: number, rate: number): Float32Array<ArrayBuffer> {
  if (!s.times.length) return new Float32Array(1);
  const start = s.times[0];
  const step = clock / rate;
  const out = new Float32Array(Math.ceil((s.length - start) / step) + Math.round(rate * 0.02));
  const highPass = 1 - Math.exp((-2 * Math.PI * 10) / rate);
  let next = 0;
  let level = s.values[0];
  let dc = level;
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    let t = start + i * step;
    const slotEnd = t + step;
    let sum = 0;
    while (next < s.times.length && s.times[next] < slotEnd) {
      sum += level * (s.times[next] - t);
      t = s.times[next];
      level = s.values[next++];
    }
    sum += level * (slotEnd - t);
    const v = sum / step;
    dc += (v - dc) * highPass;
    out[i] = v - dc;
  }
  const fade = Math.round(rate * 0.01);
  for (let i = 0; i < fade && i < out.length; i++) out[out.length - 1 - i] *= i / fade;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak) for (let i = 0; i < out.length; i++) out[i] *= 0.95 / peak;
  return out;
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
