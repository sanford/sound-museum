import type { DacStream } from '../engines/types.ts';

/**
 * The way from a number to the speaker on Defender's sound board, from the D8224 logic diagram in the game's manual.
 * It is a simple model: it counts the two capacitors whose effect the drawing lets us work out, takes the supply to be
 * exactly 12 volts, and leaves out the load of the volume knob, whose value the drawing does not give.
 */
export const PARTS = { supply: 5, R23: 3300, R26: 3300, R11: 5600, R12: 1000, R15: 1000, R16: 2.2, R17: 220, C29: 10e-6, C14: 800e-6, speaker: 8, amplifier: 12 };
const P = PARTS;

/** The current the converter draws for a number, in amps. */
export const current = (n: number) => (P.supply / P.R23) * (n / 256);
/** That current pulls the voltage down through R26, so a bigger number gives a lower voltage. */
export const voltage = (n: number) => P.supply - current(n) * P.R26;
/** The share of the voltage that gets past the resistors with the knob all the way up. */
export const SHARE = P.R15 / (P.R26 + P.R11 + P.R12 + P.R15);
export const GAIN = 1 + P.R17 / P.R16;
/** Pitches below about this one are held back, by a capacitor and the resistance it works into. */
export const corner = (farads: number, ohms: number) => 1 / (2 * Math.PI * farads * ohms);
export const CORNERS = { C29: corner(P.C29, P.R26 + P.R11 + P.R12 + P.R15), C14: corner(P.C14, P.speaker) };
/** How far up the knob can go before the loudest wave there is no longer fits the amplifier. */
export const ROOM = P.amplifier / ((voltage(0) - voltage(255)) * SHARE * GAIN);

type Audio = Float32Array<ArrayBuffer>;
/** The signal at each stop. `knob` goes from 0 to 1. */
export function follow(s: DacStream, clock: number, rate: number, knob: number) {
  const start = s.times[0] ?? 0, step = clock / rate, long = Math.max(1, Math.ceil((s.length - start) / step));
  const numbers = new Float32Array(long);
  let next = 0, level = s.values[0] ?? 0;
  for (let i = 0; i < long; i++) {
    let t = start + i * step, sum = 0;
    const end = t + step;
    for (; next < s.times.length && s.times[next] < end; next++) { sum += level * (s.times[next] - t); t = s.times[next]; level = s.values[next]; }
    numbers[i] = (sum + level * (end - t)) / step;
  }
  /** A capacitor passes changes and holds back whatever stays the same. It starts as if the sound had been playing already. */
  const block = (from: Audio, hz: number): Audio => {
    const k = 1 - Math.exp((-2 * Math.PI * hz) / rate), first = from.subarray(0, Math.round(rate * 0.05));
    let steady = first.reduce((a, v) => a + v, 0) / first.length;
    return from.map((v) => { steady += (v - steady) * k; return v - steady; });
  };
  const volts = numbers.map(voltage), centered = block(volts, CORNERS.C29), turned = centered.map((v) => v * SHARE * knob), most = P.amplifier / 2;
  let flat = 0;
  const strong = turned.map((v) => { const big = v * GAIN; if (Math.abs(big) > most) flat++; return Math.max(-most, Math.min(most, big)); });
  return { numbers, volts, centered, turned, speaker: block(strong, CORNERS.C14), flat: flat / long };
}
