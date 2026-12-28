import { nextRise } from './audio.ts';

/** The sounds that take turns at the top of the home page. */
export const TOUR: [game: string, sound: string][] = [
  ['defender', 'Start'], ['qbert', 'Riding a disc'], ['joust', 'Pterodactyl scream'], ['pacman', 'Ghosts turn blue'], ['stargate', 'Warp'],
  ['qbert', 'Q*bert swears'], ['robotron', 'Human reprogrammed'], ['pacman', 'Caught by a ghost'], ['defender', 'Lander pick-up'], ['joust', 'Wing up'],
];

/** Bars to a wave, as in the museum’s logo. */
export const BARS = 10;
/** Pick waves from all through a sound, and draw each the way the logo is drawn: as ten bars, from -1 to 1. */
export function logoBars(audio: Float32Array, waves: number) {
  const bars: number[] = [];
  let most = 0.01;
  for (const v of audio) most = Math.max(most, Math.abs(v));
  for (let n = 0; n < waves; n++) {
    // One wave runs from where the sound rises through the middle to where it next does
    const from = nextRise(audio, (n / waves) * audio.length), to = from < 0 ? -1 : nextRise(audio, from + 8);
    for (let b = 0; b < BARS; b++) {
      let sum = 0, count = 0;
      if (to > 0) for (let i = Math.floor(from + ((to - from) * b) / BARS); i < from + ((to - from) * (b + 1)) / BARS; i++) { sum += audio[i]; count++; }
      bars.push(count ? Math.max(-1, Math.min(1, (sum / count / most) * 1.15)) : 0);
    }
  }
  return bars;
}
