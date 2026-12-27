/** A pitch heard at one moment of a sound. */
export interface Heard { at: number; hz: number }

/** Look for a repeat: the smallest shift at which this moment of the sound matches itself. Returns 0 if there is none. */
function repeat(audio: Float32Array, middle: number, least: number, most: number): number {
  const start = middle - most;
  if (start < 0 || start + most * 3 >= audio.length) return 0;
  const step = Math.max(1, most >> 7);
  const miss = (shift: number) => {
    let sum = 0;
    for (let i = start; i < start + most; i += step) sum += (audio[i] - audio[i + shift]) ** 2;
    return sum;
  };
  // Each shift is judged against the ones before it, so a slow curve does not pass for a match (the YIN method)
  let total = 0, best = 0, bestScore = 1, before = 1;
  const scores = [1];
  for (let shift = 1; shift <= most; shift++) {
    const sum = miss(shift);
    total += sum;
    const score = total > 1e-4 ? (sum * shift) / total : 1;
    scores.push(score);
    if (shift < least) continue;
    if (score < 0.25 && score < bestScore) { best = shift; bestScore = score; }
    else if (best && score > before) break;
    before = score;
  }
  // It has to come around twice to count as a pitch
  if (!best || best === most || (miss(best * 2) * best) / total > 0.4) return 0;
  const [a, b, c] = [scores[best - 1], scores[best], scores[best + 1] ?? 1];
  const bend = a - 2 * b + c;
  return best + (bend > 0 ? (a - c) / (2 * bend) : 0);
}

/** Work out the pitch at `count` moments between two samples. Moments with no pitch are left out. They are unevenly
 * spaced, because even steps across a fast siren would draw slow waves that are not there. */
export function trackPitch(audio: Float32Array, rate: number, from: number, to: number, count: number): Heard[] {
  const out: Heard[] = [];
  for (let n = 0; n < count; n++) {
    const at = Math.round(from + ((n + ((n * 0.618034) % 1)) * (to - from)) / count);
    // High notes need only a glance, which keeps up with quick slides. Low ones need a longer look.
    const size = repeat(audio, at, 3, 160) || repeat(audio, at, 120, 1500);
    if (size) out.push({ at, hz: rate / size });
  }
  return out;
}

/** The share of the moments with any sound in them that have a pitch. Below a third or so, it is noise. */
export function pitchedShare(audio: Float32Array, track: Heard[], count: number): number {
  let loud = 0;
  for (let n = 0; n < count; n++) {
    const at = Math.round(((n + 0.5) * audio.length) / count);
    let low = 1, high = -1;
    for (let i = Math.max(0, at - 700); i < Math.min(audio.length, at + 700); i += 5) { low = Math.min(low, audio[i]); high = Math.max(high, audio[i]); }
    if (high - low > 0.02) loud++;
  }
  return track.length / Math.max(1, loud);
}

/** True if the pitch jumps about so much from one moment to the next that no line can be seen in it. */
export function tooQuick(track: Heard[]): boolean {
  const jumps = track.slice(1).map((p, i) => Math.abs(Math.log2(p.hz / track[i].hz))).sort((a, b) => a - b);
  return jumps.length > 20 && jumps[jumps.length >> 1] > 0.12;
}
