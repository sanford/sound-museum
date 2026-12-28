import { emacs } from './emacs.ts';
import { asJavaScript } from '../recipes/names.ts';
import { asCode, command, type Command } from './typed.ts';

export const isMac = /Mac/.test(navigator.platform);

export interface EditorOptions {
  /** What it holds, for people who can’t see the screen. */
  label: string;
  /** Shown in the top right corner. */
  corner?: string;
  /** Part of another page: Run floats in the corner of the screen, which is as tall as the program up to a limit set in the styles. */
  embedded?: boolean;
  /** The visitor pressed Run, or Command or Control and Return. */
  run: () => void;
  /** The visitor changed the program. */
  changed: () => void;
  /** The visitor typed a command, such as LOAD. `clear` takes the line it was typed on away. */
  obey: (asked: Command, clear: () => void) => void;
}
export type Editor = ReturnType<typeof createEditor>;

/** Turn an element into a small 1980s computer to write BLIP-64 on: a screen, a cursor that never goes away, and Run. */
export function createEditor(host: HTMLElement, { label, corner = '', embedded = false, run, changed, obey }: EditorOptions) {
  host.classList.add('computer');
  host.classList.toggle('embedded', embedded);
  // Within a page there is nothing below the program. The line above it says READY. until there is something else to say
  const swap = '<button class="swap" aria-pressed="false">Show JavaScript</button>';
  const go = '<button class="go run">Run</button>';
  const says = `<p class="says"><span class="message" role="status"></span> <button class="show-line" hidden></button></p>`;
  const paper = `<div class="paper"><textarea spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off"></textarea><i class="cursor" aria-hidden="true"></i><pre class="translated" tabindex="0" aria-label="The program as JavaScript" hidden></pre>${embedded ? go : ''}</div>`;
  host.innerHTML = `<p class="boot"><span>BLIP-64 V1${embedded ? '' : '<br>READY.'}</span> <span><span class="corner"></span>${embedded ? '' : `<br>${swap}`}</span></p>${embedded ? `<div class="top-row">${says}${swap}</div>${paper}` : `${paper}
    <div class="foot-row"><div class="says-row">${says}<div class="keys">${go}</div></div></div>`}`;
  const find = <T extends Element>(selector: string) => host.querySelector(selector) as T;
  const box = find<HTMLTextAreaElement>('textarea');
  box.setAttribute('aria-label', label);
  const corners = find<HTMLElement>('.corner');
  corners.textContent = corner;
  find<HTMLButtonElement>('.run').onclick = run;
  // Buttons leave the cursor where it is
  host.addEventListener('mousedown', (e) => { if ((e.target as Element).closest('button')) e.preventDefault(); });

  // ---- the program as JavaScript

  const swapper = find<HTMLButtonElement>('.swap'), translated = find<HTMLElement>('.translated');
  /** Fill the screen with the JavaScript. The lines that are different stand out. */
  function translate() {
    const mine = box.value.split('\n');
    translated.replaceChildren(...asJavaScript(box.value).split('\n').map((line, i) => {
      const span = document.createElement('span');
      span.textContent = `${line}\n`;
      span.classList.toggle('new', line !== mine[i]);
      return span;
    }));
  }
  function showJavaScript(on: boolean) {
    if (on === !translated.hidden) return;
    translated.hidden = !on;
    find('.paper').classList.toggle('swapped', on);
    swapper.ariaPressed = String(on);
    swapper.textContent = on ? 'Back to BLIP-64' : 'Show JavaScript';
    if (on) { translate(); translated.scrollTop = box.scrollTop; }
    else { box.scrollTop = translated.scrollTop; blink(); }
  }
  swapper.onclick = () => {
    const on = !!translated.hidden;
    if (on && asJavaScript(box.value) === box.value) { say(box.value.trim() ? 'This program is already plain JavaScript.' : ''); return; }
    showJavaScript(on);
    say(on ? 'The bright lines changed.' : '');
  };

  // ---- where things are

  /** A copy of the screen’s text, out of sight, to measure where things are. */
  const copy = document.createElement('div'), mark = document.createElement('span');
  copy.setAttribute('aria-hidden', 'true');
  mark.textContent = '|';
  find('.paper').append(copy);
  /** Where a place in the program is on the screen, before any scrolling. */
  function spot(at: number) {
    const style = getComputedStyle(box);
    copy.style.cssText = `position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;box-sizing:border-box;width:${box.clientWidth}px;padding:${style.padding};font:${style.font};white-space:pre-wrap;overflow-wrap:break-word`;
    copy.replaceChildren(box.value.slice(0, at), mark);
    return { top: mark.offsetTop, left: mark.offsetLeft, tall: mark.offsetHeight };
  }

  /** Scroll the screen so that a place in the program shows. */
  function reveal(at: number) {
    const { top, tall } = spot(at);
    if (top < box.scrollTop) box.scrollTop = top < tall ? 0 : top;
    else if (top + 2 * tall > box.scrollTop + box.clientHeight) box.scrollTop = top + 2 * tall - box.clientHeight;
    blink();
  }

  /** Put the cursor where the next letter goes. It is lit for a moment whenever it moves. */
  const cursor = find<HTMLElement>('.cursor');
  let cursorAt = '';
  function blink() {
    const at = box.selectionEnd, { top, left, tall } = spot(at), place = `translate(${left}px,${top - box.scrollTop}px)`;
    cursor.hidden = box.selectionStart !== at;
    cursor.classList.toggle('over', at < box.value.length && box.value[at] !== '\n');
    cursor.style.height = `${tall}px`;
    fit?.();
    if (place === cursorAt) return;
    cursorAt = cursor.style.transform = place;
    for (const a of cursor.getAnimations()) a.currentTime = 0;
  }
  document.addEventListener('selectionchange', blink);
  for (const event of ['input', 'scroll', 'select', 'focus', 'blur', 'keyup', 'pointerup']) box.addEventListener(event, blink);
  new ResizeObserver(blink).observe(box);

  /** Make the screen as tall as the program. The styles say how tall it may get. */
  const fit = embedded ? () => { const { top, tall } = spot(box.value.length); find<HTMLElement>('.paper').style.height = `${top + tall + parseFloat(getComputedStyle(box).paddingBottom) + 6}px`; } : undefined;

  // ---- changing the program

  /** Put text into the program. While the visitor is typing, their own Undo can take it back. */
  let mine = false;
  function write(text: string, from: number, to: number) {
    showJavaScript(false);
    box.setSelectionRange(from, to);
    mine = true;
    if (document.activeElement !== box || !document.execCommand(text ? 'insertText' : 'delete', false, text)) box.setRangeText(text, from, to, 'end');
    mine = false;
    reveal(box.selectionEnd);
  }

  const lineAt = (at: number) => {
    const from = box.value.lastIndexOf('\n', at - 1) + 1, end = box.value.indexOf('\n', at), to = end < 0 ? box.value.length : end;
    return { from, to, text: box.value.slice(from, to), number: box.value.slice(0, from).split('\n').length - 1 };
  };

  /** Put another program on the screen, and show its top. The cursor waits at the end, ready for more. */
  function show(code: string) {
    showJavaScript(false);
    box.value = code;
    box.setSelectionRange(code.length, code.length);
    box.scrollTop = 0;
    blink();
  }
  /** Change a number in the program without moving anything. */
  function set(code: string) {
    if (code === box.value) return;
    // A cursor after the number stays beside the same letter, or at the end
    const top = box.scrollTop, start = box.selectionStart, after = box.value.slice(start), at = code.endsWith(after) ? code.length - after.length : start;
    box.value = code;
    box.setSelectionRange(at, at);
    box.scrollTop = top;
    if (!translated.hidden) translate();
    blink();
  }

  /** Say something below the program. A `line` means something is wrong, on that line if it is not 0. */
  function say(message: string, line?: number) {
    find('.message').textContent = message || (embedded ? 'READY.' : '');
    find('.says').classList.toggle('wrong', line !== undefined);
    const show = find<HTMLButtonElement>('.show-line');
    show.hidden = !line;
    show.textContent = `Show line ${line}`;
    show.onclick = () => {
      showJavaScript(false);
      const lines = box.value.split('\n'), from = lines.slice(0, line! - 1).join('\n').length + (line! > 1 ? 1 : 0);
      box.focus();
      box.setSelectionRange(from, from + (lines[line! - 1] ?? '').length);
      reveal(from);
    };
  }

  // ---- typing

  /** Return starts a new line, as in any editor. LOAD, NEW and RUN are the exception: they are done at once. */
  function enter() {
    const from = box.selectionStart, to = box.selectionEnd, line = lineAt(from), before = box.value.slice(line.from, from), after = box.value.slice(to, lineAt(to).to);
    const asked = from === to && command(line.text);
    if (asked) { obey(asked, () => write('', Math.max(0, line.from - 1), line.to)); return; }
    // A finished line may be written the BASIC way
    const code = after.trim() ? before : asCode(before);
    const indent = /^\s*/.exec(before)![0], opens = /[{([]\s*$/.test(code), closes = /^\s*[})\]]/.test(after);
    write(`${code}\n${indent}${opens ? '  ' : ''}`, line.from, to);
    // Between two brackets, the closing one gets a line of its own
    if (opens && closes) { const at = box.selectionEnd; write(`\n${indent}`, at, at); box.setSelectionRange(at, at); }
    changed();
  }
  box.addEventListener('beforeinput', (e) => {
    if (mine || (e.inputType !== 'insertLineBreak' && e.inputType !== 'insertParagraph')) return;
    e.preventDefault();
    enter();
  });
  const emacsKey = emacs();
  box.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); return; }
    if (!isMac) return;
    if (e.ctrlKey && (e.key === '/' || e.key === '_')) { e.preventDefault(); document.execCommand('undo'); return; }
    if (e.ctrlKey !== e.altKey && !e.metaKey && !e.shiftKey && (e.ctrlKey ? e.key === 'v' : e.code === 'KeyV')) { e.preventDefault(); page(e.ctrlKey ? 1 : -1); return; }
    const edit = emacsKey(e, box.value, box.selectionStart, box.selectionEnd);
    if (!edit) return;
    e.preventDefault();
    if (edit.text !== undefined && (edit.text || edit.from < edit.to)) { write(edit.text, edit.from, edit.to); changed(); }
    if (edit.at !== undefined) { box.setSelectionRange(edit.at, edit.at); reveal(edit.at); }
  });
  /** Move the cursor a screenful down or up. */
  function page(way: number) {
    const lines = Math.max(1, Math.floor(box.clientHeight / spot(0).tall / 1.3) - 2);
    let at = box.selectionEnd;
    for (let i = 0; i < lines; i++) at = way > 0 ? Math.min(box.value.length, lineAt(at).to + 1) : Math.max(0, lineAt(at).from - 1);
    at = lineAt(at).from;
    box.setSelectionRange(at, at);
    reveal(at);
  }
  box.oninput = (e) => {
    if (mine) return;
    // A closing bracket on a line of its own belongs one step further out
    const line = lineAt(box.selectionEnd);
    if ((e as InputEvent).inputType === 'insertText' && /^ {2,}[})\]]$/.test(line.text)) write(line.text.slice(2), line.from, line.to);
    changed();
  };

  say('');
  return { box, write, lineAt, reveal, blink, show, set, say, /** For more buttons beside Run. */ keys: find<HTMLElement>('.keys'), /** For more below it. */ foot: find<HTMLElement>('.foot-row'), /** Change what the top right corner says. */ corner(text: string) { corners.textContent = text; } };
}
