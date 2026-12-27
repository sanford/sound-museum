import { statements, wrong } from './statements.ts';

const NAME = '[A-Za-z_$][\\w$]*';
const KEYWORDS = new Set('break continue debugger do else finally return try yield this null true false undefined super'.split(' '));
const bare = (line = '') => line.replace(/\/\/.*/, '').trim();

/**
 * Let a program name its sounds the easy way:
 *   laser = zap(1600, 100)   makes a new name without `let`, and keeps the sound quiet
 *   laser                    plays it
 * Lines keep their places, so mistakes are still found on the right one. `$hush` and `$again` are in `runtime.ts`.
 * With a `line`, counting from 0, the program ends after the statement on it, and only that statement is heard.
 */
export function named(code: string, line?: number): string {
  const lines = code.split('\n'), all = statements(code), before = lines.map(() => '');
  const wanted = line === undefined ? undefined : all.find((s) => s.from <= line && s.to >= line);
  const end = wanted ? wanted.to + 1 : lines.length;
  let last = '';
  all.forEach(({ from, error }, i) => {
    if (error || from >= end) return;
    const [, indent, made, name] = new RegExp(`^(\\s*)((?:const|let|var)\\s+)?(${NAME})\\s*=(?![=>])`).exec(lines[from]) ?? [];
    if (!name) return;
    // A word that has not been seen before is a new name
    if (!made && !new RegExp(`(^|[^\\w$])${name.replaceAll('$', '\\$')}(?![\\w$])`).test(lines.slice(0, from).map(bare).join('\n'))) lines[from] = `${indent}let ${lines[from].slice(indent.length)}`;
    const next = all[i + 1]?.from;
    if (next !== undefined && next < end) before[next] = `$hush(${name});`; else last = `\n$hush(${name})`;
  });
  if (wanted) before[wanted.from] += 'listenFromHere();';
  const join = (body: string[]) => body.map((l, i) => before[i] + l).slice(0, end).join('\n') + last;

  const playing = lines.map((l, i) => {
    const [, indent, name, after] = new RegExp(`^(\\s*)(${NAME})\\s*;?(\\s*(?://.*)?)$`).exec(l) ?? [];
    if (!name || KEYWORDS.has(name)) return l;
    // Not if it is only part of something that goes on over several lines
    const above = lines.slice(0, i).map(bare).filter(Boolean).at(-1) ?? '', below = lines.slice(i + 1).map(bare).find(Boolean) ?? '';
    return /[^\w$\s)}\]{;'"`]$/.test(above) || /^[^\w$\s}{'"`;/]/.test(below) ? l : `${indent}$again(${name});${after}`;
  });
  return [join(playing), join(lines)].find((c) => !wrong(c)) ?? (wanted ? join(code.split('\n')) : code);
}
