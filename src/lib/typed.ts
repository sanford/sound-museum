import { CHANGES, SIMPLE } from '../recipes/simple.ts';

/**
 * Let people type simple words the way BASIC had them: BEEP 440 becomes beep(440), and a missing last bracket is added.
 * Any other line comes back as it was.
 */
export function asCode(line: string): string {
  const [, indent = '', typed = '', gap = '', rest = '', after = ''] = /^(\s*)([a-z]+)(\s*)(.*?)(\s*\/\/.*)?$/i.exec(line) ?? [];
  // REPEAT 10, ready for what to repeat
  const again = /^(\s*)repeat\s*(?:\((\d+)\)|(\d+))\s*\{?(\s*\/\/.*)?$/i.exec(line);
  if (again) return `${again[1]}repeat(${again[2] ?? again[3]}) {${again[4] ?? ''}`;
  if (/^\s*forever\s*$/i.test(line)) return line.replace(/forever\s*/i, 'forever {');
  // The same after a dot: laser.faster 2, or laser.backwards
  const dot = new RegExp(`^(.*[\\w$)\\]]\\.(?:play|${[...CHANGES, ...SIMPLE].map((c) => c.name).join('|')}))(?:\\s+([-\\d.]+))?(\\s*//.*)?$`, 'i').exec(line);
  if (dot && !/['"`]|\/\//.test(dot[1])) return `${dot[1]}(${dot[2] ?? ''})${dot[3] ?? ''}`;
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
export function command(line: string): { name: 'load' | 'save' | 'new' | 'run' | 'list'; text: string } | undefined {
  const [, name, text] = /^\s*(load|save|new|run|list)\b\s*["“']?([^"”]*?)["”']?\s*$/i.exec(line) ?? [];
  // These could also start a line of code, such as load = 3
  if (!name || (text && !/^(load|save)$/i.test(name)) || /^[=(.[,;+\-*/]/.test(text)) return undefined;
  return { name: name.toLowerCase() as 'load', text };
}
export type Command = NonNullable<ReturnType<typeof command>>;
