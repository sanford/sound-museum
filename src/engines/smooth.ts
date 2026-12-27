/** Points drawn per cycle when a waveform is played as a continuous curve. */
export const SMOOTH_POINTS = 128;

/**
 * Turn a short wavetable into a continuous curve: measure how much of each harmonic it
 * contains (a Fourier transform), then add those sine waves back together at a much finer
 * resolution. A table that was sampled from a sine comes back as a clean sine.
 */
export function smoothWave(table: number[], points = SMOOTH_POINTS): number[] {
  const n = table.length;
  const harmonics: { h: number; cos: number; sin: number }[] = [];
  for (let h = 0; h <= n / 2; h++) {
    let cos = 0;
    let sin = 0;
    table.forEach((v, i) => {
      cos += v * Math.cos((2 * Math.PI * h * i) / n);
      sin += v * Math.sin((2 * Math.PI * h * i) / n);
    });
    const scale = (h === 0 || h === n / 2 ? 1 : 2) / n;
    harmonics.push({ h, cos: cos * scale, sin: sin * scale });
  }
  return Array.from({ length: points }, (_, k) => {
    const angle = (2 * Math.PI * k) / points;
    const v = harmonics.reduce((sum, { h, cos, sin }) => sum + cos * Math.cos(h * angle) + sin * Math.sin(h * angle), 0);
    return Math.max(0, Math.min(255, v)); // sharp corners overshoot a little
  });
}

/** Wrap into 0-256 like an 8-bit byte, but keep the fraction. */
export const wrap = (v: number) => ((v % 256) + 256) % 256;
