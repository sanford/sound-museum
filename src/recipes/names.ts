import { blocks } from './blocks.ts';
import { SIMPLE } from './simple.ts';
import { statements, wrong } from './statements.ts';

const NAME = '[A-Za-z_$][\\w$]*';
const KEYWORDS = new Set('break continue debugger do else finally return try yield this null true false undefined super'.split(' '));
const bare = (line = '') => line.replace(/\/\/.*/, '').trim();

/** The name that a line gives to something, if it does. A new name gets its `let`. */
function naming(lines: string[], from: number): string | undefined {
  const [, indent, made, name] = new RegExp(`^(\\s*)((?:const|let|var)\\s+)?(${NAME})\\s*=(?![=>])`).exec(lines[from]) ?? [];
  // JavaScript itself knows whether the name is taken: it refuses to make one twice
  if (name && !made && !wrong(`${lines.slice(0, from).join('\n')}\nlet ${name}`)) lines[from] = `${indent}let ${lines[from].slice(indent.length)}`;
  return name;
}

/** Swap every name that has a line to itself for something that plays it. */
function playing(lines: string[], play: (name: string) => string): string[] {
  return lines.map((l, i) => {
    const [, indent, name, after] = new RegExp(`^(\\s*)(${NAME})\\s*;?(\\s*(?://.*)?)$`).exec(l) ?? [];
    if (!name || KEYWORDS.has(name)) return l;
    // Not if it is only part of something that goes on over several lines
    const above = lines.slice(0, i).map(bare).filter(Boolean).at(-1) ?? '', below = lines.slice(i + 1).map(bare).find(Boolean) ?? '';
    return /[^\w$\s)}\]{;'"`]$/.test(above) || /^[^\w$\s}{'"`;/]/.test(below) ? l : `${indent}${play(name)}${after}`;
  });
}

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
    const name = error || from >= end ? undefined : naming(lines, from);
    if (!name) return;
    const next = all[i + 1]?.from;
    if (next !== undefined && next < end) before[next] = `$hush(${name});`; else last = `\n$hush(${name})`;
  });
  if (wanted) before[wanted.from] += 'listenFromHere();';
  const join = (body: string[]) => body.map((l, i) => before[i] + l).slice(0, end).join('\n') + last;
  return [join(playing(lines, (name) => `$again(${name});`)), join(lines)].find((c) => !wrong(c)) ?? (wanted ? join(code.split('\n')) : code);
}

/** A program as plain JavaScript, line for line, to show to people. It still needs the museum's words for sound. */
export function asJavaScript(code: string): string {
  const js = blocks(code), lines = js.split('\n');
  for (const { from, error } of statements(js)) if (!error) naming(lines, from);
  const played = playing(lines, (name) => (SIMPLE.some((w) => w.name === name) ? `${name}()` : `${name}.play()`)).join('\n');
  return [played, lines.join('\n')].find((c) => !wrong(c)) ?? js;
}
