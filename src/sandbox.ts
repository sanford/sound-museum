import { asCode, command, disk, find, listing, loadable, receive, type OnDisk } from './basic.ts';
import { encodeWav, streamToAudio } from './lib/audio.ts';
import { emacs } from './lib/emacs.ts';
import { fromLink, isLink, LONGEST_PROGRAM, toLink } from './lib/link.ts';
import { programKnobs, setSlider } from './lib/knobs.ts';
import { createPlayer, RATE } from './lib/player.ts';
import { prose } from './lib/prose.ts';
import { run } from './recipes/walled.ts';
import { WORDS } from './recipes/runtime.ts';
import { LISTINGS, program, type Listing } from './listings.ts';
import { SIMPLE } from './recipes/simple.ts';

const CLOCK = 3579545 / 4;
/** The most to play, in seconds. The longest sound in the museum just fits. */
const LONGEST = 61;
const START = 'beep(440)';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const box = $<HTMLTextAreaElement>('code');

// ---- keeping programs

/** `base` is the program as it was loaded, to tell whether the visitor has changed it. `shelf` holds their programs that others took the place of.
 * `waiting` is set while a program from a link has not been run yet. */
let kept = { code: START, base: START, shelf: [] as string[], waiting: false };
try {
  const saved = JSON.parse(localStorage.getItem('sandbox') ?? '{}') as Partial<typeof kept>;
  kept = { code: String(saved.code ?? START), base: String(saved.base ?? START), shelf: Array.isArray(saved.shelf) ? saved.shelf.map(String) : [], waiting: saved.waiting === true };
} catch { /* nothing usable was saved */ }

function save() {
  kept.code = box.value;
  $('back').hidden = !kept.shelf.length;
  void prepare();
  try { localStorage.setItem('sandbox', JSON.stringify(kept)); } catch { /* private windows may refuse */ }
}

/** A copy of the screen’s text, out of sight, to measure where things are. */
const copy = document.createElement('div'), mark = document.createElement('span');
copy.setAttribute('aria-hidden', 'true');
mark.textContent = '|';
$('code').parentElement!.append(copy);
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
const cursor = $('cursor');
let cursorAt = '';
function blink() {
  const at = box.selectionEnd, { top, left, tall } = spot(at), place = `translate(${left}px,${top - box.scrollTop}px)`;
  cursor.hidden = box.selectionStart !== at;
  cursor.classList.toggle('over', at < box.value.length && box.value[at] !== '\n');
  cursor.style.height = `${tall}px`;
  if (place === cursorAt) return;
  cursorAt = cursor.style.transform = place;
  for (const a of cursor.getAnimations()) a.currentTime = 0;
}
document.addEventListener('selectionchange', blink);
for (const event of ['input', 'scroll', 'select', 'focus', 'blur', 'keyup', 'pointerup']) box.addEventListener(event, blink);
new ResizeObserver(blink).observe(box);

/** Put text into the program. While the visitor is typing, their own Undo can take it back. */
let mine = false;
function write(text: string, from: number, to: number) {
  box.setSelectionRange(from, to);
  mine = true;
  if (document.activeElement !== box || !document.execCommand(text ? 'insertText' : 'delete', false, text)) box.setRangeText(text, from, to, 'end');
  mine = false;
  reveal(box.selectionEnd);
  save();
}

/** The program’s link, made ahead of time, because a browser only lets a click copy what is already there. */
let link = { code: '', hash: '' };
async function prepare() {
  const code = box.value;
  if (code === link.code || !code.trim()) return;
  const hash = await toLink(code);
  if (code === box.value) link = { code, hash };
}

/** Start on another program. If the visitor wrote the one on screen, it goes on the shelf. */
function replace(code: string, last = false) {
  const now = box.value;
  if (now.trim() && now !== kept.base) { if (last) kept.shelf.unshift(now); else kept.shelf.push(now); }
  kept.shelf = kept.shelf.slice(-20);
  if (now !== code) write(code, 0, now.length);
  kept.base = code;
  kept.waiting = false;
  box.setSelectionRange(code.length, code.length);
  save();
}

// ---- playing

let typing = 0, stale = false;
const player = createPlayer($('player'), { small: true, label: 'Your sound', ready: async () => (stale ? perform({}) : true) });
const knobs = programKnobs($('settings'), $('knobs'), (label, value) => {
  const next = setSlider(box.value, label, value);
  if (next !== box.value) { const at = box.selectionStart; box.value = next; box.setSelectionRange(at, at); save(); }
  void perform({ quiet: true });
}, () => { void perform({}).then((ok) => { if (ok) player.play(); }); });

function say(message: string, line?: number) {
  $('message').textContent = message;
  $('says').classList.toggle('wrong', line !== undefined);
  const show = $<HTMLButtonElement>('show-line');
  show.hidden = !line;
  show.textContent = `Show line ${line}`;
  show.onclick = () => {
    const lines = box.value.split('\n'), from = lines.slice(0, line! - 1).join('\n').length + (line! > 1 ? 1 : 0);
    box.focus();
    box.setSelectionRange(from, from + (lines[line! - 1] ?? '').length);
    reveal(from);
  };
}

/** Work out the sound of the program, or of one line of it. True if there is something to hear. */
async function perform({ line, quiet = false }: { line?: number; quiet?: boolean }): Promise<boolean> {
  clearTimeout(typing);
  // A program from a link stays still until the visitor asks for it
  if (kept.waiting && quiet) return false;
  if (kept.waiting) { kept.waiting = false; save(); }
  const reply = await run({ code: box.value, clock: CLOCK, maxCycles: LONGEST * CLOCK, line });
  if (!reply) return false;
  if (reply.error !== undefined) {
    if (!quiet) say(reply.unfinished ? 'Keep going…' : reply.error.replace('This recipe', 'This program'), reply.unfinished ? undefined : reply.line ?? 0);
    return false;
  }
  const { stream, sliders } = reply.result;
  if (line === undefined) knobs.show(sliders);
  stale = false;
  if (!quiet) say(stream.times.length || line !== undefined ? 'READY.' : 'That ran, but it made no sound.');
  if (!stream.times.length) { if (line === undefined) player.load(new Float32Array(1)); return false; }
  player.load(streamToAudio(stream, CLOCK, RATE), { caption: stream.truncated ? 'Cut off after a minute' : line !== undefined ? `Line ${line + 1}` : 'What the program sounds like' });
  return true;
}
const play = async (line?: number) => { player.stop(); if (await perform({ line })) player.play(); };

// ---- typing

const lineAt = (at: number) => {
  const from = box.value.lastIndexOf('\n', at - 1) + 1, end = box.value.indexOf('\n', at), to = end < 0 ? box.value.length : end;
  return { from, to, text: box.value.slice(from, to), number: box.value.slice(0, from).split('\n').length - 1 };
};

const READ_FIRST = 'This came from a link. Read it, then press Run.';
/** Show a program from a link, without running it. */
async function open(hash: string) {
  const code = await fromLink(hash);
  if (code === undefined) { say('That link is damaged. Part of it may be missing.', 0); void perform({ quiet: true }); return; }
  player.stop();
  replace(code);
  kept.waiting = true;
  save();
  rest();
  box.setSelectionRange(0, 0);
  box.scrollTop = 0;
}
/** Show nothing of a program that has not been run. */
function rest() { knobs.show([]); player.load(new Float32Array(1), { caption: 'Press Run to hear it' }); stale = true; say(READ_FIRST); }

/** Put a program on the screen, ready to run. */
function show(name: string, code: string) {
  player.stop();
  replace(code);
  say(`Loaded ${name}. Press Run.`);
  box.setSelectionRange(0, 0); // a program is read from the top
  box.scrollTop = 0;
  void perform({ quiet: true });
}
function load({ game, sound }: OnDisk, changed?: string) {
  show(`${changed ? 'your ' : ''}${game.title}: ${sound.name}`, changed ?? listing({ game, sound }));
  // Changes from the workshop are the visitor's own work, so they are kept like any other
  if (changed) { kept.base = ''; save(); }
}
const type = (l: Listing) => show(l.name, program(l));

/** Do what a command says. The line it was typed on is taken away first. */
function obey({ name, text }: NonNullable<ReturnType<typeof command>>, { from, to }: ReturnType<typeof lineAt>) {
  player.stop();
  const untouched = box.value.slice(0, Math.max(0, from - 1)) === kept.base;
  write('', Math.max(0, from - 1), to);
  if (untouched) kept.base = box.value;
  if (name === 'new') clear();
  else if (name === 'run') void play();
  else if (name === 'list') say('Your program is already on the screen.');
  else if (!text) { say('Which sound? Choose one from the list, or type its name after LOAD.'); }
  else {
    const typed = LISTINGS.find((l) => l.name === text.trim().toUpperCase()), found = find(text);
    if (typed) type(typed);
    else if (found) load(found);
    else say(find(text, disk) ? 'That line was spoken by an actor, so it has no program to load.' : `There is no sound called “${text}”. The list has them all.`, 0);
  }
}

/** Return starts a new line, as in any editor. LOAD, NEW and RUN are the exception: they are done at once. */
function enter() {
  const from = box.selectionStart, to = box.selectionEnd, line = lineAt(from), before = box.value.slice(line.from, from), after = box.value.slice(to, lineAt(to).to);
  const asked = from === to && command(line.text);
  if (asked) { obey(asked, line); return; }
  // A finished line may be written the BASIC way
  const code = after.trim() ? before : asCode(before);
  const indent = /^\s*/.exec(before)![0], opens = /[{([]\s*$/.test(code), closes = /^\s*[})\]]/.test(after);
  write(`${code}\n${indent}${opens ? '  ' : ''}`, line.from, to);
  // Between two brackets, the closing one gets a line of its own
  if (opens && closes) { const at = box.selectionEnd; write(`\n${indent}`, at, at); box.setSelectionRange(at, at); }
  touched();
}
box.addEventListener('beforeinput', (e) => {
  if (mine || (e.inputType !== 'insertLineBreak' && e.inputType !== 'insertParagraph')) return;
  e.preventDefault();
  enter();
});
const isMac = /Mac/.test(navigator.platform), emacsKey = emacs();
box.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void play(); return; }
  if (!isMac) return;
  if (e.ctrlKey && (e.key === '/' || e.key === '_')) { e.preventDefault(); document.execCommand('undo'); return; }
  if (e.ctrlKey !== e.altKey && !e.metaKey && !e.shiftKey && (e.ctrlKey ? e.key === 'v' : e.code === 'KeyV')) { e.preventDefault(); page(e.ctrlKey ? 1 : -1); return; }
  const edit = emacsKey(e, box.value, box.selectionStart, box.selectionEnd);
  if (!edit) return;
  e.preventDefault();
  if (edit.text !== undefined && (edit.text || edit.from < edit.to)) { write(edit.text, edit.from, edit.to); touched(); }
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
/** The visitor changed the program, so picture its sound again once they pause. */
function touched() {
  save();
  stale = true;
  clearTimeout(typing);
  typing = window.setTimeout(() => { if (!player.playing) void perform({ quiet: true }); }, 400);
}
box.oninput = (e) => {
  if (mine) return;
  // A closing bracket on a line of its own belongs one step further out
  const line = lineAt(box.selectionEnd);
  if ((e as InputEvent).inputType === 'insertText' && /^ {2,}[})\]]$/.test(line.text)) write(line.text.slice(2), line.from, line.to);
  touched();
};

/** Add a line below the one the visitor is on, or fill it in if it is empty, and play it. */
function add(example: string) {
  const line = lineAt(box.selectionEnd), empty = !line.text.trim();
  write(empty ? example : `\n${example}`, empty ? line.from : line.to, line.to);
  if (kept.waiting) say(READ_FIRST);
  else void play(lineAt(box.selectionEnd).number);
}
function clear() { player.stop(); replace(''); say('READY.'); void perform({ quiet: true }); }

// ---- the page

$('emacs').hidden = !isMac || matchMedia('(pointer:coarse)').matches;
$('on-disk').textContent = String(loadable.length);
for (const { name, example, meaning, code } of SIMPLE) {
  const tap = document.createElement('button'), li = document.createElement('li');
  tap.textContent = name;
  tap.onclick = () => add(example);
  $('taps').append(tap);
  li.innerHTML = '<button></button><p></p><pre></pre>';
  const button = li.querySelector('button')!;
  button.textContent = example;
  button.title = 'Add this line to your program';
  button.onclick = () => { add(example); $('player').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  li.querySelector('p')!.textContent = meaning;
  li.querySelector('pre')!.textContent = code;
  $('simple').append(li);
}
for (const [example, meaning] of WORDS) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = example; prose(dd, meaning); $('words').append(dt, dd); }

for (const l of LISTINGS) {
  const li = document.createElement('li');
  li.innerHTML = '<h3></h3><p></p><pre></pre><p class="dare"><b>Now break it.</b> <span></span></p><button class="go quiet">Load</button>';
  li.querySelector('h3')!.textContent = l.name;
  prose(li.querySelector('p')!, l.story);
  li.querySelector('pre')!.textContent = l.code;
  li.querySelector('.dare span')!.textContent = l.dare;
  const button = li.querySelector('button')!;
  button.setAttribute('aria-label', `Load ${l.name}`);
  button.onclick = () => { type(l); document.querySelector('.computer')!.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  $('listings').append(li);
}

const picker = $<HTMLSelectElement>('load');
for (const game of new Set(loadable.map((d) => d.game))) {
  const group = document.createElement('optgroup');
  group.label = game.title;
  loadable.forEach((d, i) => { if (d.game === game) group.append(new Option(d.sound.name, String(i))); });
  picker.append(group);
}
picker.onchange = () => { if (picker.value) { player.stop(); load(loadable[+picker.value]); } picker.value = ''; };

// Buttons leave the cursor where it is
for (const button of document.querySelectorAll('#taps button, #simple button, .actions button, #run, #new, #back')) button.addEventListener('mousedown', (e) => e.preventDefault());
$('run').onclick = () => void play();
$('new').onclick = clear;
$('back').onclick = () => { player.stop(); const code = kept.shelf.pop(); if (code === undefined) return; replace(code, true); kept.base = ''; save(); say('READY.'); void perform({ quiet: true }); };
$('share').onclick = async () => {
  if (!box.value.trim()) { say('There is no program to send yet.', 0); return; }
  if (box.value.length > LONGEST_PROGRAM) { say('This program is too long for a link.', 0); return; }
  if (link.code !== box.value) await prepare();
  const url = location.origin + location.pathname + link.hash;
  try { await navigator.clipboard.writeText(url); say('Link copied. The whole program is in it, so anyone can open it.'); }
  catch { history.replaceState(null, '', url); say('Copy the address of this page. The whole program is in it.'); }
};
$('download').onclick = async () => {
  const reply = await run({ code: box.value, clock: CLOCK, maxCycles: LONGEST * CLOCK });
  if (!reply) return;
  if (reply.error !== undefined) { say(reply.error, reply.line ?? 0); return; }
  if (!reply.result.stream.times.length) { say('There is no sound to download yet.', 0); return; }
  const url = URL.createObjectURL(new Blob([encodeWav(streamToAudio(reply.result.stream, CLOCK, RATE), RATE)], { type: 'audio/wav' })), a = document.createElement('a');
  a.href = url;
  a.download = 'my-sound.wav';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

box.value = kept.code;
box.setSelectionRange(box.value.length, box.value.length);
box.focus({ preventScroll: true });
reveal(box.value.length);
save();
/** Open the sound the address asks for, then forget it, so that a reload brings back the visitor's program and not the sound again. */
function arrive() {
  const hash = location.hash, asked = receive(hash);
  if (location.hash) history.replaceState(null, '', location.pathname);
  if (asked) { player.stop(); load(asked.found, asked.changed); }
  else if (isLink(hash)) { void open(hash); return true; }
  return !!asked;
}
window.addEventListener('hashchange', arrive);
if (!arrive()) { if (kept.waiting) rest(); else void perform({ quiet: true }); }
