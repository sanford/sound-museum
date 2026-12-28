import { withGames } from './lib/game-links.ts';
import { encode, SpeechChip } from './engines/cvsd.ts';
import { curve, dot, GREEN, line } from './lib/lesson.ts';
import { exhibits, look, TRICKS } from './exhibits/index.ts';
import type { Sound } from './exhibits/types.ts';
import { clip, hear } from './lib/clip.ts';
import { createBackdrop } from './lib/backdrop.ts';
import { createPlayer } from './lib/player.ts';
import { drawBits, surface } from './lib/scope.ts';
import { waveSwap } from './lib/wave-swap.ts';
import { evenOut, robotVoice } from './lib/voice.ts';
import { newIssue } from './lib/github.ts';
import points from './map.json';

const BASE = import.meta.env.BASE_URL;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const page = (game: string, sound?: Sound) => `${BASE}${game}/${sound ? `#${sound.slug}` : ''}`;

createBackdrop($<HTMLCanvasElement>('waves'), document.querySelector<HTMLElement>('.hello')!);

// ---- the games

const cards = exhibits.map(({ game, cover, hook }) => {
  const card = document.createElement('article');
  card.className = 'card';
  card.dataset.game = game.id;
  card.innerHTML = `<a class="face"><img class="shot" alt=""><picture><source media="(prefers-reduced-motion: reduce)"><img class="logo"></picture><p></p><small></small></a><div class="few"></div><a class="all"></a>`;
  card.querySelector<HTMLImageElement>('.shot')!.src = BASE + look(game.id, cover).sound.picture;
  card.querySelector('source')!.srcset = BASE + game.logo.still;
  Object.assign(card.querySelector('.logo')!, { src: BASE + game.logo.moving, alt: game.title });
  card.querySelector('p')!.textContent = hook;
  card.querySelector('small')!.textContent = `${game.credit}, ${game.year}`;
  const all = card.querySelector<HTMLAnchorElement>('.all')!;
  all.textContent = `See how all ${game.sounds.length} sounds were made`;
  all.href = card.querySelector<HTMLAnchorElement>('.face')!.href = page(game.id);
  // Six from all through the list, so that they are not all the player's own ship
  const drawn = game.groups.flatMap(([, names]) => names.map((name) => look(game.id, name).sound)).filter((s) => s.icon);
  for (let k = 0; k < 6; k++) {
    const sound = drawn[Math.floor(((k + 0.5) / 6) * drawn.length)], a = document.createElement('a');
    a.href = page(game.id, sound);
    a.title = a.ariaLabel = `See how ${sound.name} was made`;
    a.innerHTML = `<img src="${BASE}${sound.icon}" alt="">`;
    card.querySelector('.few')!.append(a);
  }
  $('cards').append(card);
  return { card, words: `${game.title} ${game.year} ${game.credit} ${game.sounds.map((s) => s.name).join(' ')}`.toLowerCase() };
});
const ask = document.createElement('article');
ask.className = 'card ask-us';
ask.innerHTML = `<h3>Which game should be next?</h3><p>Tell us a game, a device or a sound you would like to take apart.</p><a class="go quiet" href="${newIssue('suggestion.yml')}">Suggest one</a>`;
$('cards').append(ask);
// Once there are too many games to take in at a glance
const find = $<HTMLInputElement>('find');
find.parentElement!.hidden = cards.length < 12;
find.oninput = () => { for (const { card, words } of cards) card.hidden = !words.includes(find.value.trim().toLowerCase()); };

// ---- the tricks

for (const { title, term, text, from, swap } of TRICKS) {
  const card = document.createElement('article'), first = look(...from[0]), label = `${first.sound.name}, ${first.game.title}`;
  card.dataset.game = first.game.id;
  card.innerHTML = '<h3></h3><p></p><div class="listen"></div><small>Used in</small><div class="uses"></div>';
  card.querySelector('h3')!.append(title, Object.assign(document.createElement('span'), { textContent: term }));
  card.querySelector('p')!.replaceChildren(...withGames(text));
  $('ideas').append(card);
  if (swap) {
    card.classList.add('wide');
    waveSwap(card.querySelector('.listen')!);
  } else {
    const player = createPlayer(card.querySelector('.listen')!, { small: true, label });
    void clip(first.sound, first.game.clock).then((audio) => player.load(audio));
  }
  for (const [id, name] of from) {
    const { game, sound } = look(id, name), a = document.createElement('a');
    a.href = page(id, sound);
    a.innerHTML = `<img src="${BASE}${sound.icon}" alt=""><span><b></b><i></i></span>`;
    a.querySelector('b')!.textContent = name;
    a.querySelector('i')!.textContent = game.title;
    card.querySelector('.uses')!.append(a);
  }
}

// ---- the map: tap one, or press and drag to play across it

const sky = $('sky'), tag = $('tag'), pick = $('pick');
let dragging = false, dragged = false;
/** Put a label above a sound, or below it near the top, without leaving the map. */
const place = (label: HTMLElement, by: HTMLElement) => {
  label.hidden = false;
  const half = label.offsetWidth / 2, above = by.offsetTop > label.offsetHeight + 40;
  label.style.left = `${Math.min(sky.clientWidth - half, Math.max(half, by.offsetLeft))}px`;
  label.style.top = `${above ? by.offsetTop - label.offsetHeight - 30 : by.offsetTop + 30}px`;
};
const stars = points.map((p) => {
  const { game } = exhibits.find((e) => e.game.id === p.game)!, sound = game.sounds.find((s) => s.slug === p.sound)!;
  const b = document.createElement('button');
  b.className = 'star';
  b.ariaLabel = `Play ${sound.name}, ${game.title}`;
  b.dataset.game = p.game;
  b.style.setProperty('--x', String(p.x));
  b.style.setProperty('--y', String(p.y));
  b.innerHTML = sound.icon ? `<img src="${BASE}${sound.icon}" alt="" loading="lazy" draggable="false">` : '<i></i>';
  const strike = () => {
    tag.hidden = true;
    void hear(sound, game.clock, b);
    pick.querySelector('b')!.textContent = sound.name;
    pick.querySelector('small')!.textContent = `${game.title}, ${p.seconds.toFixed(1)} s`;
    pick.querySelector('a')!.href = page(p.game, sound);
    place(pick, b);
  };
  b.onclick = () => { if (!dragged) strike(); };
  b.onpointerenter = (e) => {
    if (e.pointerType !== 'mouse') return;
    if (dragging) { dragged = true; strike(); } else if (!b.classList.contains('on')) { tag.textContent = sound.name; place(tag, b); }
  };
  b.onpointerleave = () => { tag.hidden = true; };
  sky.append(b);
  return b;
});
sky.onpointerdown = (e) => { dragged = false; dragging = e.pointerType === 'mouse' && !(e.target as Element).closest('#pick'); };
addEventListener('pointerup', () => { dragging = false; });

let only = '';
const filters = exhibits.map(({ game }) => {
  const b = document.createElement('button');
  b.textContent = game.title;
  b.ariaPressed = 'false';
  b.dataset.game = game.id;
  b.onclick = () => {
    only = only === game.id ? '' : game.id;
    for (const f of filters) f.ariaPressed = String(f.dataset.game === only);
    for (const star of stars) star.classList.toggle('off', !!only && star.dataset.game !== only);
    pick.hidden = true;
  };
  $('filters').append(b);
  return b;
});

// ---- sound as numbers

const samples = $<HTMLCanvasElement>('samples');
new ResizeObserver(() => {
  const { g, w, h } = surface(samples), y = (x: number) => h / 2 - h * 0.42 * (0.7 * Math.sin((x / w) * 13) + 0.3 * Math.sin((x / w) * 26 + 1));
  curve(g, 0, w, y, GREEN);
  for (let x = 12; x < w; x += 24) { line(g, x, h, x, y(x)); dot(g, x, y(x)); }
}).observe(samples);

// ---- the speech chip

const chip = new SpeechChip(), bits = $<HTMLCanvasElement>('bits'), START = 3000;
const speech = encode(evenOut(robotVoice(15500), 15500)).subarray(0, START + 100), spoken = Array.from(speech, (bit) => chip.step(bit));
new ResizeObserver(() => {
  const end = START + Math.min(96, Math.floor(bits.clientWidth / 6));
  drawBits(bits, speech.subarray(START, end), spoken.slice(START, end));
}).observe(bits);
