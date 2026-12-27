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

/**
 * Let a program repeat or cut a block, without an arrow:
 *   repeat(10) { beep() }        is   repeat(10, () => { beep() });
 *   repeat(10, i) { beep(i) }    is   repeat(10, (i) => { beep(i) });
 * JavaScript has no meaning for these, so nothing that worked before is changed. Lines keep their places.
 */
export function blocks(code: string): string {
  let out = '', done = 0;
  const ends: number[] = [];
  for (let i = 0; i < code.length;) {
    if (i === ends.at(-1)) { out += `${code.slice(done, i)}});`; done = ++i; ends.pop(); continue; }
    const word = /^(repeat|cut)[ \t]*\(/.exec(code.slice(i, i + 40));
    if (!word || /[\w$.]$|function\s+$/.test(code.slice(Math.max(0, i - 20), i))) { i = past(code, i); continue; }
    const open = i + word[0].length - 1, shut = close(code, open), body = shut < 0 ? null : /^\)[ \t]*\{/.exec(code.slice(shut, shut + 40));
    if (!body) { i = open + 1; continue; }
    const inside = code.slice(open + 1, shut), [, times, count] = (word[1] === 'repeat' && /^([\s\S]+),\s*([A-Za-z_$][\w$]*)\s*$/.exec(inside)) || [, inside, ''];
    const start = shut + body[0].length;
    out += `${code.slice(done, open + 1)}${times}, (${count}) => {`;
    done = i = start;
    // A block that is not finished yet stays open, so that the mistake is still found
    const end = close(code, start - 1);
    if (end >= 0) ends.push(end);
  }
  return out + code.slice(done);
}
