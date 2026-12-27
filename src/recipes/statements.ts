import { blocks } from './blocks.ts';

/** A part of a program that stands on its own, as line numbers from 0. `error` is set if it does not make sense. */
export interface Statement { from: number; to: number; error?: Error }

/** How many brackets a line leaves open, not counting any in text or comments. */
function open(line: string): number {
  const bare = line.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\/\/.*/g, '');
  return (bare.match(/[([{]/g)?.length ?? 0) - (bare.match(/[)\]}]/g)?.length ?? 0);
}

/** Check that some code makes sense, without running it. */
export function wrong(code: string): Error | undefined {
  try { new Function(`"use strict"; { ${code}\n}`); } catch (error) { return error as Error; }
}

/** Divide a program into its statements, so that one can be played or blamed. */
export function statements(code: string): Statement[] {
  code = blocks(code);
  const lines = code.split('\n'), pieces: Statement[] = [];
  for (let i = 0, depth = 0, from = 0; i < lines.length; i++) {
    if (!depth) from = i;
    depth = Math.max(0, depth + open(lines[i]));
    if ((!depth || i === lines.length - 1) && lines.slice(from, i + 1).join('').trim()) pieces.push({ from, to: i });
  }
  const found: Statement[] = [];
  const text = (from: number, to: number) => lines.slice(from, to + 1).join('\n');
  for (let i = 0; i < pieces.length; i++) {
    const { from, to } = pieces[i], error = wrong(text(from, to));
    // A loop may have its body on the next line, and an `else` belongs to what came before
    let last = i;
    if (error) while (last < pieces.length - 1 && last - i < 4 && wrong(text(from, pieces[last].to))) last++;
    if (error && !wrong(text(from, pieces[last].to))) { found.push({ from, to: pieces[last].to }); i = last; }
    else if (error && found.length && !found.at(-1)!.error && !wrong(text(found.at(-1)!.from, to))) found.at(-1)!.to = to;
    else found.push(error ? { from, to, error } : { from, to });
  }
  return found;
}

/** True for an error that only means there is more to come. */
export const unfinished = (error: Error) => /unexpected end|unexpected token '}'|missing \) after/i.test(error.message);
