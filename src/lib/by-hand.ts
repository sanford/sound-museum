/** The stages of a synth, and the arcade sound that did each one in code. */
export interface ByHand {
  /** The lesson it belongs to, which is also its place in the page. */
  id: string;
  game: string; sound: string;
  /** The lines of the program to show. Each is the start of a line in it, and they come in order. */
  lines: string[];
}
export const BY_HAND: ByHand[] = [
  { id: 'wave', game: 'defender', sound: 'Human lands', lines: ['out = 255 - out', 'put(out, half', 'const pause', 'wait(14 * pause'] },
  { id: 'width', game: 'defender', sound: 'Coin', lines: ['repeat(steps, off)', 'const on = steps', 'wait(off', 'put(255', 'put(0, 10)', '}'] },
  { id: 'table', game: 'qbert', sound: 'Q*bert hops', lines: ['const wave = [', 'place += stride', 'put(wave['] },
  { id: 'coins', game: 'defender', sound: 'Fire', lines: ['function bit', 'const out = random', 'const top', 'random = (top', 'return out', '}'] },
  { id: 'mix', game: 'robotron', sound: 'Coin 5', lines: ['sum = wrap(sum + level', 'put(floor(sum', 'const noise =', 'const down', 'put(floor(wrap(down'] },
  { id: 'bend', game: 'pacman', sound: 'Siren 1', lines: ['left--', 'if (left === 0)', 'way = -way', 'pitch = (pitch', 'frame(pitch'] },
  { id: 'envelope', game: 'defender', sound: 'Fire', lines: ['for (let level', 'repeat(count)', 'const on = bit', 'put(on ? level'] },
  { id: 'filter', game: 'defender', sound: 'Thrust', lines: ['const target', 'const up', 'put(level, 10)', 'place += up', 'level = floor'] },
  { id: 'effects', game: 'defender', sound: 'Human scream', lines: ['repeat(4, v)', 'phase[v] = wrap', 'if (phase[v] > 127)', 'put(sum'] },
];

/** Those lines, taken from the whole program. A gap is marked with an ellipsis. */
export function excerpt(program: string, starts: string[]) {
  const all = program.split('\n'), found: string[] = [];
  let at = -1;
  for (const start of starts) {
    const next = all.findIndex((l, i) => i > at && l.trim().startsWith(start));
    if (next < 0) throw new Error(`No line starts with ${start}`);
    // Skipping only an empty line or a wait is not worth a mark
    if (at >= 0 && all.slice(at + 1, next).some((l) => l.trim() && !/^\s*(wait\(|\/\/)/.test(l))) found.push(`${all[next].match(/^ */)![0]}…`);
    found.push(all[next]);
    at = next;
  }
  const indent = Math.min(...found.filter((l) => l.trim()).map((l) => l.search(/\S/)));
  return found.map((l) => l.slice(indent));
}
