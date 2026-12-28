import { seconds, times, type Dial, type Step } from './analysis/kit.ts';
import { more, type More } from './analysis/more.ts';
import { slotCycles, slotSeconds } from './engines/slot.ts';
import { exhibits } from './exhibits/index.ts';
import type { Sound } from './exhibits/types.ts';
import { peakOf, streamToAudio } from './lib/audio.ts';
import { clip, sketch } from './lib/clip.ts';
import { withGames } from './lib/game-links.ts';
import { newIssue } from './lib/github.ts';
import { createPlayer, hush, RATE, type Opening, type Player } from './lib/player.ts';
import { closeStart, drawClose, fitPitches } from './lib/scope.ts';
import { createWorkshop, LONGEST } from './workshop.ts';

const BASE = import.meta.env.BASE_URL;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Each game has its own page, which names the game to show. */
const { game } = exhibits.find((e) => e.game.id === document.body.dataset.game)!, { clock } = game;
const sounds = game.groups.flatMap(([, names]) => names.map((name) => game.sounds.find((s) => s.name === name)!));
let sound: Sound | undefined;
const workshop = createWorkshop(game);
const player = createPlayer($('player'), { label: '', rows: true });

// ---- how the sound is made

type Heard = [Float32Array<ArrayBuffer>, Opening];
/** Where steps are compared, they share one volume, so that smaller pushes really are quieter. */
const volumes = new WeakMap<Step, number>();

function hearStep(step: Step, value?: number): Heard {
  const { dial, before } = step, { picture, render } = dial && value !== undefined ? dial.at(value) : step;
  const stream = render(LONGEST * clock, clock), old = before?.(LONGEST * clock, clock);
  let full = volumes.get(step);
  if (full === undefined) {
    const compare = before ? [before] : dial ? [dial.at(dial.min).render, dial.at(dial.max).render] : [];
    volumes.set(step, full = compare.reduce((most, make) => Math.max(most, peakOf(make(clock, clock), clock, RATE)), 0));
  }
  const audio = streamToAudio(stream, clock, RATE, full), opening: Opening = { caption: '', before: old && streamToAudio(old, clock, RATE, full) };
  if (picture !== 'whole' && 'pitch' in picture) Object.assign(opening, { caption: 'The white line is the pitch', pitches: fitPitches(picture.pitch, stream, clock, audio.length / RATE) });
  else if (picture !== 'whole' && 'wave' in picture) {
    // Every wave is the same, so loop one from a little way in, once the sound has settled
    const { wave } = picture, samples = (wave * RATE) / clock, from = Math.round((0.1 * RATE) / samples) * samples;
    Object.assign(opening, { loop: true, view: { from, to: from + samples }, paint: (c: HTMLCanvasElement) => drawClose(c, stream, wave, false, old) });
  } else if (picture !== 'whole' && stream.times.length) {
    // So close up, draw the pushes themselves, exactly as the program makes them
    const { close, loudest } = picture, from = ((stream.times[closeStart(stream, close, loudest)] - stream.times[0]) * RATE) / clock;
    Object.assign(opening, { view: { from, to: from + (close * RATE) / clock }, paint: (c: HTMLCanvasElement) => drawClose(c, stream, close, loudest, old) });
  }
  return [audio, opening];
}

/** Some steps last half a minute, so none are worked out until they are close to the screen. */
const waiting = new Map<Element, () => void>();
const nearby = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) waiting.get(e.target)?.(); }, { rootMargin: '400px' });

/** One step: its words, its own small player and, if it has one, its slider. */
function stepCard(step: Step, question?: More) {
  const li = document.createElement('li');
  li.innerHTML = '<div><h3></h3><p></p></div><div></div>';
  li.querySelector('h3')!.textContent = step.title;
  li.querySelector('p')!.textContent = step.text;
  const fill = () => { if (waiting.delete(player.host)) { nearby.unobserve(player.host); player.load(...hearStep(step, step.dial?.start)); } };
  const player = createPlayer(li.lastElementChild as HTMLElement, { small: true, label: step.title, ready: async () => { fill(); return true; } });
  waiting.set(player.host, fill);
  nearby.observe(player.host);
  if (question) li.querySelector('p')!.after(Object.assign(link(question.question, `${BASE}primer/#${question.stop}`), { className: 'more' }));
  if (step.dial) li.firstElementChild!.append(dialFor(step, step.dial, player, fill));
  return li;
}

/** The slider of a step. Moving it redraws the step, and plays it until you let go. */
function dialFor(step: Step, dial: Dial, player: Player, fill: () => void) {
  const label = document.createElement('label');
  label.className = 'dial';
  label.innerHTML = '<b></b><output></output><input class="big-range" type="range">';
  label.querySelector('b')!.textContent = dial.label;
  const input = label.querySelector('input')!, output = label.querySelector('output')!;
  Object.assign(input, { min: String(dial.min), max: String(dial.max), value: String(dial.start) });
  const say = () => {
    output.textContent = `${input.value}: ${dial.at(input.valueAsNumber).note}`;
    input.setAttribute('aria-valuetext', output.textContent);
    input.style.setProperty('--at', String((input.valueAsNumber - dial.min) / (dial.max - dial.min || 1)));
  };
  say();
  let frame = 0, letGo = 0;
  /** The slider started the sound, so letting go stops it. If the visitor pressed play, it carries on. */
  let started = false;
  input.oninput = () => {
    cancelAnimationFrame(frame);
    clearTimeout(letGo);
    say();
    frame = requestAnimationFrame(function move() {
      if (!label.isConnected) return;
      // Let one hand-over finish before the next
      if (player.swapping) { frame = requestAnimationFrame(move); return; }
      fill();
      started ||= !player.playing;
      player.swap(...hearStep(step, input.valueAsNumber));
    });
  };
  // Leave long enough to hear a quick click or a key press
  input.onchange = () => {
    clearTimeout(letGo);
    letGo = window.setTimeout(() => { if (started && label.isConnected) player.stop(); started = false; }, 350);
  };
  return label;
}

/** What to know about how the game uses the sound, after the last step. */
function ending({ slot, engine, params }: Sound) {
  if (!slot) return '';
  if (slot.repeats > 1) return ` In the game it starts ${times(slot.repeats)}, ${seconds(slotSeconds(slot) / slot.repeats)} apart.`;
  const cut = engine.render(params, slotCycles(slot, clock) * 1.1, clock).truncated;
  return cut ? ` In the game you may hear less of it, because other sounds can cut in after ${seconds(slotSeconds(slot))}.` : '';
}

// ---- opening a sound

const link = (text: string, href: string) => Object.assign(document.createElement('a'), { textContent: text, href });
const starred = (s: Sound) => (s.recreated ? `${s.name}*` : s.name);

/** Show an image, or hide its place. */
function picture(id: string, path: string | undefined, alt = '') {
  const img = $<HTMLImageElement>(id);
  img.hidden = !path;
  if (path) Object.assign(img, { src: BASE + path, alt });
}

function describe(next: Sound) {
  document.title = `${next.name} - ${game.title} - Digital Sound Museum`;
  $('name').textContent = starred(next);
  // The first sentence says what it is. The rest is for the workshop.
  const plain = /^.*?[.!?](?=\s|$)/.exec(next.note)?.[0] ?? next.note;
  $('plain').replaceChildren(...withGames(plain, game.id));
  $('details').replaceChildren(...withGames(next.note.slice(plain.length).trim(), game.id));
  $('links').hidden = !next.links;
  $('links').replaceChildren(...(next.links ?? []).map((x) => (typeof x === 'string' ? x : link(x[0], x[1].startsWith('http') ? x[1] : BASE + x[1]))));
  picture('picture', next.picture, `${game.title} screenshot: ${next.name}`);
  picture('sprite', next.picture ? undefined : next.icon);
  // A sound nobody has placed yet has no picture, so its spot asks for help
  const unknown = !next.picture && !next.icon;
  $('scene').classList.toggle('unknown', unknown);
  $('ask').hidden = !unknown;
  $<HTMLAnchorElement>('help-link').href = newIssue('correction.yml', `${game.title}: ${next.name}`);
  $('learn').hidden = !next.recreated;
  $<HTMLAnchorElement>('learn').hash = next.slug;
  document.querySelectorAll<HTMLElement>('[data-slug]').forEach((a) => { a.ariaCurrent = String(a.dataset.slug === next.slug); });
  const at = sounds.indexOf(next);
  for (const [way, to] of [['before', sounds.at(at - 1)!], ['after', sounds[(at + 1) % sounds.length]]] as const) {
    document.querySelectorAll<HTMLAnchorElement>(`[data-turn=${way}]`).forEach((a) => { a.href = `#${to.slug}`; a.title = to.name; });
  }
}

async function select(next: Sound, play: boolean) {
  hush();
  sound = next;
  describe(next);
  player.reset();
  nearby.disconnect();
  waiting.clear();
  const parts = [$('steps').parentElement!, $('workshop')];
  if (next.engine.recording) {
    for (const part of parts) part.hidden = true;
    player.load(new Float32Array(0), { name: next.name, caption: 'Loading the recording' });
    try { await next.engine.recording.load(); } catch {
      if (sound === next) { sound = undefined; player.load(new Float32Array(0), { name: next.name, caption: 'The recording did not load. Click its name to try again' }); }
      return;
    }
    if (sound !== next) return;
  }
  for (const part of parts) part.hidden = false;
  const stream = next.engine.render(next.params, (next.seconds ?? LONGEST) * clock, clock);
  player.load(streamToAudio(stream, clock, RATE), { name: next.name, caption: stream.truncated ? `Cut off at ${next.seconds ?? LONGEST} seconds` : '' });
  const { steps } = next.engine.explain(next.params, clock), questions = more(steps);
  $('steps').replaceChildren(...steps.map((step, i) => stepCard(step, questions[i])));
  $('end').textContent = `That’s the whole sound.${ending(next)}`;
  workshop.open(next);
  // Last, once everything else on the page is ready
  if (play) player.play();
}

// ---- every sound of the game: a list beside the page, and a card each at the end of it

/** Set when the visitor chooses a sound, so that it plays. A page that has just been opened stays quiet. */
let chosen = false;
/** The address does the rest, unless it names this sound already. */
const choose = (s: Sound) => () => {
  chosen = true;
  if (location.hash.slice(1) === s.slug && sound !== s) show();
  else if (sound === s) { scrollTo(0, 0); player.seek(0); player.play(); chosen = false; }
};
const drawn = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) {
    drawn.unobserve(e.target);
    const canvas = e.target as HTMLCanvasElement, s = sounds.find((x) => x.slug === canvas.dataset.wave)!;
    clip(s, clock).then((audio) => sketch(canvas, audio), () => {});
  }
}, { rootMargin: '300px' });

for (const [title, names] of game.groups) {
  $('sounds').append(Object.assign(document.createElement('h2'), { textContent: title }));
  for (const s of names.map((name) => sounds.find((x) => x.name === name)!)) {
    const row = document.createElement('a'), tile = document.createElement('a');
    row.innerHTML = `${s.icon ? `<img src="${BASE}${s.icon}" alt="">` : '<i></i>'}<span></span>`;
    row.querySelector('span')!.textContent = starred(s);
    tile.className = s.icon ? '' : 'plain';
    tile.innerHTML = `<b></b>${s.icon ? `<img src="${BASE}${s.icon}" alt="" loading="lazy">` : ''}<canvas data-wave="${s.slug}"></canvas>`;
    tile.querySelector('b')!.textContent = starred(s);
    for (const a of [row, tile]) { a.href = `#${s.slug}`; a.dataset.slug = s.slug; a.onclick = choose(s); }
    $('sounds').append(row);
    $('tiles').append(tile);
    drawn.observe(tile.querySelector('canvas')!);
  }
}
document.querySelectorAll<HTMLElement>('[data-turn]').forEach((a) => { a.onclick = () => { chosen = true; }; });

// The list scrolls with the page. Once its end is in view it stays there, so that the space beside a long page is never empty.
const list = $('sounds');
const settle = () => { list.style.top = `${Math.min(20, innerHeight - list.offsetHeight - 20)}px`; };
new ResizeObserver(settle).observe(list);
addEventListener('resize', settle);

// ---- the game itself

$<HTMLSourceElement>('logo-still').srcset = BASE + game.logo.still;
Object.assign($('logo'), { src: BASE + game.logo.moving, alt: game.title });
$('credit').firstElementChild!.textContent = `${sounds.length} sounds`;
$('credit').lastElementChild!.textContent = `${game.credit}, ${game.year}`;
document.querySelector('.to-all')!.textContent = `All ${sounds.length} sounds`;
$('more').textContent = `More from ${game.title}`;
const words = (...parts: (string | Node)[]) => { const p = document.createElement('p'); p.append(...parts); return p; };
const fact = (name: string, value: string, href?: string) => {
  const dt = document.createElement('dt'), dd = document.createElement('dd');
  dt.append(href ? link(name, href) : name);
  dd.textContent = value;
  return [dt, dd];
};
$('makers-text').append(
  ...game.makers.text.map((text) => words(...withGames(text, game.id))),
  words('Sources: ', ...game.makers.sources.flatMap(([name, href], i) => [i ? ', ' : '', link(name, href)]), '.'),
  words('Know more, or see a mistake? ', link('Tell us on GitHub', newIssue('correction.yml', `${game.title}: credits`)), '.'),
);
$('makers').append(...game.makers.people.flatMap(([name, work, href]) => fact(name, work, href)));
$('notes-text').append(...game.notes.text.map((text) => words(...withGames(text, game.id))));
if (game.notes.more) $('notes-text').append(words(game.notes.more[0], ' ', link(game.notes.more[1], BASE + game.notes.more[2]), '.'));
$('specs').append(...game.notes.specs.flatMap(([name, value]) => fact(name, value)));

/** The address can name a sound, as in /stargate/#mutant-shot, or a place on the page. Otherwise the first sound is open. */
function show() {
  const hash = location.hash.slice(1), part = ['who', 'all', 'machine', 'workshop'].includes(hash);
  if (part && sound) return;
  if (!part) scrollTo(0, 0);
  void select(sounds.find((s) => s.slug === hash) ?? sounds[0], chosen);
  chosen = false;
}
addEventListener('hashchange', show);
show();
