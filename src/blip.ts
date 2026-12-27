import { disk, find, listing, loadable, receive, type OnDisk } from './basic.ts';
import { encodeWav, programAudio } from './lib/audio.ts';
import { createEditor, isMac } from './lib/editor.ts';
import { fromLink, isLink, LONGEST_PROGRAM, toLink } from './lib/link.ts';
import { programKnobs, setSlider } from './lib/knobs.ts';
import { createPlayer, RATE } from './lib/player.ts';
import { prose } from './lib/prose.ts';
import type { Command } from './lib/typed.ts';
import { run } from './recipes/walled.ts';
import { WORDS } from './recipes/runtime.ts';
import { LISTINGS, program, type Listing } from './listings.ts';
import { CHANGES, SIMPLE } from './recipes/simple.ts';

const CLOCK = 3579545 / 4;
/** The most to play, in seconds. The longest sound in the museum just fits. */
const LONGEST = 61;
const START = 'beep(440)';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const editor = createEditor($('computer'), { label: 'Your program', corner: `${loadable.length} SOUNDS ON DISK`, run: () => void play(), changed: touched, obey });
const { box, say, lineAt } = editor;
const write = (text: string, from: number, to: number) => { editor.write(text, from, to); save(); };

// ---- keeping programs

/** `base` is the program as it was loaded, to tell whether the visitor has changed it. `shelf` holds their programs that others took the place of.
 * `waiting` is set while a program from a link has not been run yet. */
let kept = { code: START, base: START, shelf: [] as string[], waiting: false };
try {
  // The page was once called the sandbox, and visitors’ programs are still kept under that name
  const saved = JSON.parse(localStorage.getItem('sandbox') ?? '{}') as Partial<typeof kept>;
  kept = { code: String(saved.code ?? START), base: String(saved.base ?? START), shelf: Array.isArray(saved.shelf) ? saved.shelf.map(String) : [], waiting: saved.waiting === true };
} catch { /* nothing usable was saved */ }

function save() {
  kept.code = box.value;
  $('back').hidden = !kept.shelf.length;
  void prepare();
  try { localStorage.setItem('sandbox', JSON.stringify(kept)); } catch { /* private windows may refuse */ }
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
  if (next !== box.value) { editor.set(next); save(); }
  void perform({ quiet: true });
}, () => { void perform({}).then((ok) => { if (ok) player.play(); }); });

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
  if (!quiet) say(stream.times.length || line !== undefined ? '' : 'That ran, but it made no sound.');
  if (!stream.times.length) { if (line === undefined) player.load(new Float32Array(1)); return false; }
  player.load(programAudio(reply.result, CLOCK, RATE), { caption: stream.truncated ? 'Cut off after a minute' : line !== undefined ? `Line ${line + 1}` : 'What the program sounds like' });
  return true;
}
const play = async (line?: number) => { player.stop(); if (await perform({ line })) player.play(); };

// ---- opening programs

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

/** Do what a command says. */
function obey({ name, text }: Command, takeAway: () => void) {
  player.stop();
  // Taking the command away again is not a change of the visitor's
  const { from } = lineAt(box.selectionStart), untouched = box.value.slice(0, Math.max(0, from - 1)) === kept.base;
  takeAway();
  save();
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

/** The visitor changed the program, so picture its sound again once they pause. */
function touched() {
  save();
  stale = true;
  clearTimeout(typing);
  typing = window.setTimeout(() => { if (!player.playing) void perform({ quiet: true }); }, 400);
}
/** Add a line below the one the visitor is on, or fill it in if it is empty, and play it. */
function add(example: string) {
  const line = lineAt(box.selectionEnd), empty = !line.text.trim();
  write(empty ? example : `\n${example}`, empty ? line.from : line.to, line.to);
  if (kept.waiting) say(READ_FIRST);
  else void play(lineAt(box.selectionEnd).number);
}
function clear() { player.stop(); replace(''); say(''); void perform({ quiet: true }); }

// ---- the page

$('emacs').hidden = !isMac || matchMedia('(pointer:coarse)').matches;
const taps = document.createElement('div'), fresh = document.createElement('button');
taps.className = 'taps';
taps.setAttribute('role', 'group');
taps.setAttribute('aria-label', 'Add a line');
editor.foot.append(taps);
fresh.className = 'go quiet';
fresh.textContent = 'New';
fresh.onclick = clear;
editor.keys.prepend(fresh);
/** A word to try, what it does, and the code behind it. */
function wordCard(host: HTMLElement, { example, meaning, code }: (typeof SIMPLE)[number]) {
  const li = document.createElement('li');
  li.innerHTML = '<button></button><p></p><pre></pre>';
  const button = li.querySelector('button')!;
  button.textContent = example;
  button.title = 'Add this line to your program';
  button.onclick = () => { add(example); $('player').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  prose(li.querySelector('p')!, meaning);
  li.querySelector('pre')!.textContent = code;
  host.append(li);
}
for (const word of SIMPLE) {
  const tap = document.createElement('button');
  tap.textContent = word.name;
  tap.onclick = () => add(word.example);
  taps.append(tap);
  wordCard($('simple'), word);
}
for (const change of CHANGES) wordCard($('changes'), change);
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
for (const button of document.querySelectorAll('.cards button, .actions button, #back')) button.addEventListener('mousedown', (e) => e.preventDefault());
$('back').onclick = () => { player.stop(); const code = kept.shelf.pop(); if (code === undefined) return; replace(code, true); kept.base = ''; save(); say(''); void perform({ quiet: true }); };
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
  const url = URL.createObjectURL(new Blob([encodeWav(programAudio(reply.result, CLOCK, RATE), RATE)], { type: 'audio/wav' })), a = document.createElement('a');
  a.href = url;
  a.download = 'my-sound.wav';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

box.value = kept.code;
box.setSelectionRange(box.value.length, box.value.length);
box.focus({ preventScroll: true });
editor.reveal(box.value.length);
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
