/** The visitor's own programs, by name. They are kept in this browser, and can go to another as files. */
export interface Saved { name: string; code: string }
const KEY = 'blip-disk';

/** Names are in capitals, as they were on an old computer. */
export const tidy = (name: string) => name.replace(/["“”]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30).trim().toUpperCase();

/** Every saved program, in order of name. Read afresh each time, since another tab may have saved one. */
export function programs(): Saved[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(all) ? all.filter((p): p is Saved => typeof p?.name === 'string' && typeof p?.code === 'string') : [];
  } catch { return []; }
}

/** True if the browser really kept them. */
function keep(all: Saved[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(all.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })))); return true; } catch { return false; }
}

export const saved = (name: string): Saved | undefined => programs().find((p) => p.name === tidy(name));
export const put = (name: string, code: string): boolean => keep([...programs().filter((p) => p.name !== tidy(name)), { name: tidy(name), code }]);
export const remove = (name: string): boolean => keep(programs().filter((p) => p.name !== tidy(name)));

/** What to call a program's file, without the letters that some computers refuse. */
export const fileName = (name: string, kind = 'blip') => `${tidy(name).replace(/[\\/:*?<>|\x00-\x1f]/g, '-').replace(/^\.+/, '') || 'MY SOUND'}.${kind}`;
/** A program's name, from its file. A browser adds (1) to a second copy. */
export const nameOf = (file: string) => tidy(file.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/ ?\(\d+\)$/, ''));
