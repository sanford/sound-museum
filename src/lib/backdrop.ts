import { look } from '../exhibits/index.ts';
import type { Sound } from '../exhibits/types.ts';
import { clip, hear } from './clip.ts';
import { BARS, logoBars, TOUR } from './logo-bars.ts';
import { hush, RATE } from './player.ts';

const still = matchMedia('(prefers-reduced-motion: reduce)');
/** Bars to a second: while the sound plays, and while it is quiet. */
const PACE = 45, DRIFT = 5;
/** How many sounds stand behind the front one, how long each stays in front, and how long the next takes to step forward, in seconds. */
const DEEP = 4, STAY = 11, STEP = 1.8;
/** The logo’s orange in front, sinking into the purple of the sky with distance. */
const HAZE = [[255, 122, 31], [186, 52, 116], [122, 38, 142], [84, 32, 136], [62, 26, 118]];
/** Enough bars to cross the widest screen in the farthest row. */
const LONG = 1400;

/** One sound’s row of bars, newest first. */
interface Row { game: string; title: string; clock: number; sound: Sound; bars: number[]; next: number; line: number[]; travel: number }

async function load([id, name]: [string, string]): Promise<Row> {
  const { game, sound } = look(id, name), audio = await clip(sound, game.clock);
  const bars = logoBars(audio, Math.max(4, Math.round(((audio.length / RATE) * PACE) / BARS)));
  const row: Row = { game: id, title: game.title, clock: game.clock, sound, bars, next: 0, line: [], travel: 0 };
  // Begin with a full row, so that nothing has to grow in
  for (let i = 0; i < LONG; i++) pull(row);
  return row;
}
/** The next bar of a sound, over and over, with a rest before it starts again. */
function pull(row: Row) {
  row.line.unshift(row.bars[row.next] ?? 0);
  row.next = (row.next + 1) % (row.bars.length + 8);
  if (row.line.length > LONG) row.line.pop();
}

/** Real museum sounds as rows of the logo’s bars, one behind another. The front one is named in `hello`, where it can be heard and opened. */
export function createBackdrop(canvas: HTMLCanvasElement, hello: HTMLElement) {
  const g = canvas.getContext('2d')!, rows: Row[] = [];
  let turn = 0, last = 0, seen = true, waited = 0, moving = 0, left = 0, chosen = false;

  const label = document.createElement('div');
  label.className = 'flying';
  label.innerHTML = '<img alt=""><p><small></small><b></b></p><div><button><svg viewBox="0 0 24 24" aria-hidden="true"><path class="start" d="M7 4v16l13-8z"/><path class="stop" d="M6 6h12v12H6z"/></svg>Hear It</button><a class="go">Create It</a></div>';
  const button = label.querySelector('button')!, link = label.querySelector('a')!, base = import.meta.env.BASE_URL;
  const name = ({ game, title, sound }: Row) => {
    label.querySelector('small')!.textContent = `A wave from ${title}`;
    label.querySelector('b')!.textContent = sound.name;
    label.querySelector('img')!.src = base + sound.icon;
    link.href = `${base}${game}/#${sound.slug}`;
    if (!label.isConnected) hello.append(label);
  };
  // Someone who has heard this sound, or is reaching for it, should find it still there
  const held = () => chosen || label.matches(':hover, :focus-within');
  button.onclick = async () => {
    if (button.classList.contains('on')) { hush(); left = 0; return; }
    // While one sound hands over to the next, the name already belongs to the one stepping forward
    const row = rows[moving ? 1 : 0];
    chosen = true;
    await hear(row.sound, row.clock, button);
    row.next = 0;
    left = row.bars.length;
  };

  async function fill() {
    while (rows.length <= DEEP) {
      rows.push(await load(TOUR[turn++ % TOUR.length]));
      if (rows.length === 1) name(rows[0]);
      if (still.matches) paint(0);
    }
  }

  function paint(dt: number) {
    const scale = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); }
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, w, h);
    const small = w < 700, step = small ? 11 : 16, tall = small ? 4 : 6, foot = canvas.parentElement!.offsetHeight - 68 - 11 * tall;
    if (!moving && !left && !held() && rows.length > DEEP) waited += dt;
    if (waited > STAY) { waited = 0; moving = 0.0001; name(rows[1]); }
    if (moving) moving += dt / STEP;
    if (moving >= 1) { moving = 0; rows.shift(); void fill(); }
    const gone = moving * moving * (3 - 2 * moving), loud = moving ? 1 : 0;
    // The farthest first, so that near ones cover them
    for (let i = Math.min(DEEP, rows.length - 1); i >= 0; i--) {
      const row = rows[i], d = i - gone, size = 0.66 ** d, y = Math.round(foot - (1 - size) * (small ? 66 : 107)), wide = step * size;
      const playing = left > 0 && i === loud;
      if (playing) left = Math.max(0, left - dt * PACE);
      row.travel += dt * (playing ? PACE : DRIFT);
      while (row.travel >= 1) { row.travel -= 1; pull(row); }
      const k = Math.min(HAZE.length - 1.001, Math.max(0, d)), near = HAZE[Math.floor(k)], far = HAZE[Math.floor(k) + 1];
      g.fillStyle = `rgb(${near.map((v, j) => Math.round(v + (far[j] - v) * (k % 1))).join(' ')} / ${Math.max(0, d < 0 ? 1 + d : Math.min(1, DEEP - d))})`;
      for (let b = 0; b * wide < w + wide * 2; b++) {
        const v = row.line[b] ?? 0, high = Math.max(2 * size, Math.round(Math.abs(v) * 11) * tall * size);
        g.fillRect(w - (b + row.travel) * wide, v >= 0 ? y - high : y, wide * 0.8, high);
      }
    }
  }

  function frame(t: number) {
    if (seen) paint(Math.min(0.05, (t - last) / 1000));
    last = t;
    if (!still.matches) requestAnimationFrame(frame);
  }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(canvas);
  new ResizeObserver(() => paint(0)).observe(canvas);
  setTimeout(fill);
  requestAnimationFrame(frame);
}
