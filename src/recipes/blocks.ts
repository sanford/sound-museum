/** Where the bracket opened at `from` closes, or -1. Text and comments don't count. */
function close(code: string, from: number): number {
  let depth = 0;
  for (let i = from; i < code.length; i = past(code, i)) {
    if ('([{'.includes(code[i])) depth++;
    else if (')]}'.includes(code[i]) && !--depth) return i;
  }
  return -1;
}

/** The place after this letter, or after the whole of a text or comment that starts here. */
function past(code: string, i: number): number {
  const c = code[i], two = code.slice(i, i + 2);
  if (two === '//') { const end = code.indexOf('\n', i); return end < 0 ? code.length : end; }
  if (two === '/*') { const end = code.indexOf('*/', i + 2); return end < 0 ? code.length : end + 2; }
  if (!`'"\``.includes(c)) return i + 1;
  for (let k = i + 1; k < code.length; k++) {
    if (code[k] === '\\') k++;
    else if (code[k] === c) return k + 1;
    else if (code[k] === '\n' && c !== '`') return k;
  }
  return code.length;
}

const NAME = '[A-Za-z_$][\\w$]*';
const FOR = new RegExp(`^for\\s*\\(\\s*(?=(${NAME})\\s+of\\b)`), WORD = /^(repeat|cut|sweep)[ \t]*\(/, DOT = /^\.(each|map)[ \t]*\(/, FOREVER = /^forever[ \t]*\{/;
const DEFINED = new RegExp(`^(${NAME})\\(([\\w$\\s,=.]*)\\)[ \\t]*=(?![=>])`);
const NAMES = new RegExp(`^[\\s\\[]*${NAME}[\\s\\]]*(,[\\s\\[]*${NAME}[\\s\\]]*)*$`);

/**
 * BLIP-64 says a few things more plainly than JavaScript, which has no meaning for any of these:
 *   repeat(10) { beep() }                 is   repeat(10, () => { beep() });
 *   repeat(10, i) { beep(i) }             is   repeat(10, (i) => { beep(i) });
 *   sweep(200, 900, 5, hz) { beep(hz) }   is   sweep(200, 900, 5).each((hz) => { beep(hz) });
 *   list.each(hz) { beep(hz) }            is   list.each((hz) => { beep(hz) });
 *   list.map(hz) { hz * 2 }               is   list.map((hz) => hz * 2);
 *   forever { beep() }                    is   for (;;) { beep() }
 *   for (hz of list) { beep(hz) }         is   for (const hz of list) { beep(hz) }     if hz is a new name
 *   shape(x) = sin(x)                     is   const shape = (x) => sin(x)
 * A line that starts with a list also stands by itself. Lines keep their places, so mistakes are found on the right one.
 */
export function blocks(code: string): string {
  let out = '', done = 0;
  /** The brackets that are open, and what to put in place of the one that closes each. */
  const opened: { bracket: string; close?: string }[] = [];
  /** Swap the code from `from` to `to`. */
  const swap = (from: number, to: number, text: string) => { out += code.slice(done, from) + text; done = to; };
  /** The next thing after a place, past any space and comments. */
  const next = (at: number) => { while (at < code.length && (/\s/.test(code[at]) || /^\/[/*]/.test(code.slice(at, at + 2)))) at = past(code, at); return code[at] ?? ''; };

  for (let i = 0, last = ''; i < code.length;) {
    const c = code[i];
    if (/\s/.test(c) || /^\/[/*]/.test(code.slice(i, i + 2))) { i = past(code, i); continue; }
    const inBlock = !opened.length || opened.at(-1)!.bracket === '{', newLine = !code.slice(code.lastIndexOf('\n', i - 1) + 1, i).trim();
    const starts = !/[\w$.]/.test(code[i - 1] ?? ''), ahead = code.slice(i, i + 200);
    if (')]}'.includes(c)) {
      const close = opened.pop()?.close;
      // The end of a statement, unless something still follows
      if (close) swap(close === ')' ? code.slice(0, i).trimEnd().length : i, i + 1, close.endsWith(')') && !'.),]?:&|+-*/%'.includes(next(i + 1) || ';') ? `${close};` : close);
    } else if ('([{'.includes(c)) {
      if (c === '[' && inBlock && newLine && /[\w$)\]}'"`]/.test(last)) swap(i, i, ';');
      opened.push({ bracket: c });
    } else {
      let found: RegExpExecArray | null;
      if (starts && (found = FOREVER.exec(ahead))) {
        swap(i, i + found[0].length, 'for (;;) {');
        opened.push({ bracket: '{' });
        i += found[0].length; last = '{'; continue;
      }
      // Unless it was made with `let` before, and may be wanted afterwards
      if (starts && (found = FOR.exec(ahead)) && !/^(const|let|var)$/.test(found[1]) && !new RegExp(`\\b(let|var)\\s+([\\w$]+\\s*,\\s*)*${found[1].replaceAll('$', '\\$')}(?![\\w$])`).test(code.slice(0, i))) {
        swap(i, i + found[0].length, `${found[0]}const `);
        opened.push({ bracket: '(' });
        i += found[0].length; last = '('; continue;
      }
      if (starts && inBlock && newLine && (found = DEFINED.exec(ahead))) {
        swap(i, i + found[0].length, `const ${found[1]} = (${found[2]}) =>`);
        i += found[0].length; last = '='; continue;
      }
      if ((found = c === '.' ? DOT.exec(ahead) : starts && !/function\s+$/.test(code.slice(Math.max(0, i - 20), i)) ? WORD.exec(ahead) : null)) {
        const open = i + found[0].length - 1, shut = close(code, open), body = shut < 0 ? null : /^\)[ \t]*\{/.exec(code.slice(shut, shut + 40));
        const inside = code.slice(open + 1, shut), dot = c === '.', word = found[1];
        const [, times = '', name = ''] = !dot && word !== 'cut' ? new RegExp(`^([\\s\\S]+),\\s*(${NAME})\\s*$`).exec(inside) ?? [] : [];
        // `repeat(times = 2) {` is the start of a definition, not a use
        if (body && (dot ? !inside.trim() || NAMES.test(inside) : (word !== 'sweep' || name) && !/^\s*[\w$]+\s*=[^=]/.test(inside))) {
          const start = shut + body[0].length, end = close(code, start - 1), what = code.slice(start, end);
          // A single sum is the answer. Anything longer has to say what it returns.
          const answer = word === 'map' && end >= 0 && !/\b(return|const|let|if|for)\b|;/.test(what);
          // On one line it needs no brackets, unless JavaScript would take it for something else
          let flat = what;
          for (let was = ''; was !== flat;) { was = flat; flat = flat.replace(/\([^()[\]{}]*\)|\[[^()[\]{}]*\]/g, '_'); }
          const short = answer && what.trim() && !/[\n,{'"`]|\/\//.test(flat) ? what.length - what.trimStart().length : -1;
          swap(open + 1, start + Math.max(0, short), `${dot ? `(${inside})` : word === 'sweep' ? `${times}).each((${name})` : `${name ? times : inside}, (${name})`} => ${short >= 0 ? '' : answer ? '(' : '{'}`);
          opened.push({ bracket: '{', close: short >= 0 ? ')' : answer ? '))' : '})' });
          i = start; last = '{'; continue;
        }
      }
    }
    // Whole words are passed at once
    const whole = /^[\w$]+/.exec(ahead)?.[0].length ?? 0;
    i = whole ? i + whole : past(code, i);
    last = code[i - 1];
  }
  return out + code.slice(done);
}
