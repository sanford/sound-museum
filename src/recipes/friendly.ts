/** How many letters to change, add, drop or swap to turn one word into another. */
function apart(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i && j ? 0 : i + j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

/** The word that was probably meant, if any is close. */
export function closest(word: string, known: string[]): string | undefined {
  const near = known.map((k) => ({ k, far: apart(word.toLowerCase(), k.toLowerCase()) })).sort((a, b) => a.far - b.far)[0];
  return near && near.far <= Math.max(1, Math.floor(word.length / 3)) ? near.k : undefined;
}

/** Say what a browser's error means in plain words. Anything unusual is left as it is. */
export function friendly(message: string, known: string[]): string {
  const unknown = /^(?:Can't find variable: )?([\w$]+)(?: is not defined)?$/.exec(message);
  if (unknown && message !== unknown[1]) {
    const meant = closest(unknown[1], known);
    return `I don’t know “${unknown[1]}”.${meant ? ` Did you mean ${meant}?` : ''}`;
  }
  if (/unexpected end|unexpected token '}'|missing \) after|unexpected eof/i.test(message)) return 'Something is not finished. Is a ) or a } missing?';
  if (/invalid or unexpected token/i.test(message)) return 'Something here does not belong. Does every quote have a partner?';
  if (/constant variable/i.test(message)) return 'This was made with const, so it can’t change. Make it with let.';
  if (/illegal break|illegal continue|'break' is only valid|unlabeled continue/i.test(message)) return 'break and continue only work inside forever, for and while.';
  const twice = /Identifier '([^']+)' has already been declared/.exec(message);
  if (twice) return `There are two things called “${twice[1]}”. Give one of them another name.`;
  const dotted = /^(.+)\.([\w$]+) is not a function/.exec(message);
  if (dotted) {
    const meant = closest(dotted[2], known);
    return `Nothing here can do “.${dotted[2]}”.${meant ? ` Did you mean .${meant}?` : ''}`;
  }
  const not = /^([\w$.]+) is not a function/.exec(message);
  if (not) return `“${not[1]}” isn’t a function, so it can’t do anything.`;
  return message;
}
