import { slider, type Recipe } from './templates.ts';

/** What the speech chip does, in the recipe language. `bits` holds the recording. */
export const SPEECH_RECIPE = `let level = 0     // the output, from -512 to 511
let loudness = 63 // how strong the nudges are, from 0 to 4032
let last = [0, 0, 0]

for (let i = 0; i < bits.length; i++) {
  const bit = bits[i]
  const up = bit === 0
  last = [last[1], last[2], bit]

  // Close to the top or bottom, ignore a bit that pushes further out
  if (up ? level < 384 : level > -384) {
    // Three bits the same means the voice is moving fast, so nudge harder.
    // Otherwise, nudge more gently.
    const steady = last[0] === last[1] && last[1] === last[2]
    loudness += (steady ? 63 : 0) - floor(loudness / 64)

    // Always sink back a little towards the middle
    level -= floor(level / 16)

    // The nudge
    const nudge = max(2, floor(loudness / 64))
    if (up ? level < 384 : level > -384) level += up ? nudge : -nudge
  }

  // Sinistar's program takes 56 ticks to send a bit, and 14 more to fetch each new byte.
  // Fewer ticks make the voice faster and higher.
  analog(128 + level / 4, i % 8 === 7 ? 70 : 56)
}
`;

/** The same recipe with a slider for the speed. */
export const speechRecipe = (ticks: number): Recipe['code'] => `// \`bits\` holds the recording, one 0 or 1 after another. This is all the chip does with them.
const ticks = ${slider('Ticks between bits', ticks, 28, 112)}
${SPEECH_RECIPE.replace('i % 8 === 7 ? 70 : 56', 'i % 8 === 7 ? ticks + 14 : ticks')}`;
