import { exhibits } from './exhibits/index.ts';
import type { Exhibit, Sound } from './exhibits/types.ts';
import { SIMPLE } from './recipes/simple.ts';

/**
 * Let people type simple words the way BASIC had them: BEEP 440 becomes beep(440), and a missing last bracket is added.
 * Any other line comes back as it was.
 */
export function asCode(line: string): string {
  const [, indent = '', typed = '', gap = '', rest = '', after = ''] = /^(\s*)([a-z]+)(\s*)(.*?)(\s*\/\/.*)?$/i.exec(line) ?? [];
  const word = SIMPLE.find((w) => w.name === typed.toLowerCase())?.name;
  if (!word) return line;
  if (!rest) return `${indent}${word}()${after}`;
  if (rest.startsWith('(')) {
    const bare = rest.replace(/'[^']*'|"[^"]*"/g, ''), short = bare.split('(').length - bare.split(')').length;
    return `${indent}${word}${rest}${short > 0 && !/[,({[]$/.test(rest) ? ')'.repeat(short) : ''}${after}`;
  }
  return gap && /^[-\d."']/.test(rest) ? `${indent}${word}(${rest})${after}` : line;
}

/** A command typed on a line of its own, as on an old computer. */
export function command(line: string): { name: 'load' | 'new' | 'run' | 'list'; text: string } | undefined {
  const [, name, text] = /^\s*(load|new|run|list)\b\s*["“']?([^"”]*?)["”']?\s*$/i.exec(line) ?? [];
  // `new` and `run` could also start a line of code
  if (!name || (text && name.toLowerCase() !== 'load')) return undefined;
  return { name: name.toLowerCase() as 'load', text };
}

export interface OnDisk { game: Exhibit; sound: Sound }
/** Every sound with a program. Spoken lines are recordings, so they have none. */
export const disk: OnDisk[] = exhibits.flatMap(({ game }) => game.groups.flatMap(([, names]) => names.map((name) => ({ game, sound: game.sounds.find((s) => s.name === name)! }))));
export const loadable = disk.filter(({ sound }) => !sound.engine.recording);

const plain = (text: string): string[] => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
/** Find a sound by its name, with or without its game. */
export function find(text: string, among = loadable): OnDisk | undefined {
  const wanted = plain(text);
  if (!wanted.length) return undefined;
  const named = (d: OnDisk) => plain(d.sound.name).join(' ');
  return among.find((d) => named(d) === wanted.join(' '))
    ?? among.find((d) => `${d.game.id} ${named(d)}` === wanted.join(' '))
    ?? among.find((d) => { const all = plain(`${d.game.title} ${d.sound.name}`); return wanted.every((w) => all.includes(w)) && wanted.some((w) => plain(d.sound.name).includes(w)); });
}

/** A sound's program, with its name at the top. A program changed in the workshop can go in its place. */
export const listing = ({ game, sound }: OnDisk, code = sound.recipes(sound.params)[0].code) => `// ${game.title}: ${sound.name}\n${code}`;

// ---- from a sound's page to the sandbox

/** Where a changed program waits while the sandbox opens. */
const WAITING = 'to-sandbox';
/** A sound's address in the sandbox. */
export const place = ({ game, sound }: OnDisk) => `#${game.id}/${sound.slug}`;
/** Leave a program for the sandbox to pick up, or nothing if the sound is as the game plays it. */
export function send(from: OnDisk, code: string) {
  try {
    if (listing(from, code) === listing(from)) localStorage.removeItem(WAITING);
    else localStorage.setItem(WAITING, JSON.stringify({ at: place(from), code: listing(from, code) }));
  } catch { /* without storage, the sandbox opens the original */ }
}
/** What an address asks for, with the visitor's changes if they made any. They are picked up once. */
export function receive(at: string): { found: OnDisk; changed?: string } | undefined {
  const found = loadable.find((d) => place(d) === at);
  if (!found) return undefined;
  let changed: string | undefined;
  try {
    const left = JSON.parse(localStorage.getItem(WAITING) ?? 'null') as { at: string; code: string } | null;
    if (left?.at === at) changed = String(left.code);
    localStorage.removeItem(WAITING);
  } catch { /* the original will do */ }
  return { found, changed };
}
