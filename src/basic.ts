import { exhibits } from './exhibits/index.ts';
import type { Exhibit, Sound } from './exhibits/types.ts';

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

// ---- from a sound's page to the BLIP-64 page

/** Where a changed program waits while the BLIP-64 page opens. */
const WAITING = 'to-blip';
/** A sound's address on the BLIP-64 page. */
export const place = ({ game, sound }: OnDisk) => `#${game.id}/${sound.slug}`;
/** Leave a program for the BLIP-64 page to pick up, or nothing if the sound is as the game plays it. */
export function send(from: OnDisk, code: string) {
  try {
    if (listing(from, code) === listing(from)) localStorage.removeItem(WAITING);
    else localStorage.setItem(WAITING, JSON.stringify({ at: place(from), code: listing(from, code) }));
  } catch { /* without storage, that page opens the original */ }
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
