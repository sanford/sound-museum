/** What a key does to the text: put `text` in place of `from` to `to`, or only move the cursor to `at`. */
export interface Edit { from: number; to: number; text?: string; at?: number }
export type Key = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'>;

/**
 * The Emacs keys that a Mac text box leaves out, or keeps a separate clipboard for. Ctrl-F, B, N, P, D, H and T already work there.
 * Elsewhere Ctrl-A, F and V have other jobs, so this is for the Mac alone.
 */
export function emacs() {
  /** The text last cut, for Ctrl-Y. */
  let killed = '';
  /** Several cuts in a row, in the same place, are kept together. This is where the last one was, or -1. */
  let place = -1;
  return (e: Key, text: string, from: number, to: number): Edit | undefined => {
    const joined = place >= 0 && place === (from < to ? -1 : from);
    if (!['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) place = -1;
    if (e.metaKey || e.ctrlKey === e.altKey) return undefined;
    const end = text.indexOf('\n', to), lineEnd = end < 0 ? text.length : end, lineStart = text.lastIndexOf('\n', from - 1) + 1;
    const wordEnd = to + /^[^\p{L}\p{N}]*[\p{L}\p{N}]*/u.exec(text.slice(to))![0].length;
    let wordStart = from;
    while (wordStart && !/[\p{L}\p{N}]/u.test(text[wordStart - 1])) wordStart--;
    while (wordStart && /[\p{L}\p{N}]/u.test(text[wordStart - 1])) wordStart--;
    const cut = (a: number, b: number, before = false): Edit => {
      const piece = text.slice(a, b);
      killed = !joined ? piece : before ? piece + killed : killed + piece;
      place = a;
      return { from: a, to: b, text: '' };
    };
    const stay = { from, to }, move = (at: number): Edit => ({ from, to, at });
    if (e.ctrlKey) {
      if (e.shiftKey && e.key !== '_') return undefined;
      switch (e.key.toLowerCase()) {
        case 'a': return move(text.lastIndexOf('\n', to - 1) + 1);
        case 'e': return move(lineEnd);
        // At the end of a line, cut the line break itself
        case 'k': return cut(to, lineEnd === to ? Math.min(text.length, to + 1) : lineEnd);
        case 'u': return cut(lineStart, from, true);
        case 'w': return from < to ? cut(from, to) : stay;
        case 'y': return killed ? { from, to, text: killed } : stay;
        case 'o': return { from, to, text: '\n', at: from };
        case 'g': return move(to);
      }
      return undefined;
    }
    // With Option held, the key types a symbol, so go by its place on the keyboard
    switch (e.code) {
      case 'KeyF': return move(wordEnd);
      case 'KeyB': return move(wordStart);
      case 'KeyD': return cut(to, wordEnd);
      case 'Backspace': return from < to ? cut(from, to) : cut(wordStart, from, true);
      case 'KeyW': if (from < to) killed = text.slice(from, to); return move(to);
      case 'Comma': return e.shiftKey ? move(0) : undefined;
      case 'Period': return e.shiftKey ? move(text.length) : undefined;
    }
    return undefined;
  };
}
