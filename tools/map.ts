// Work out where each sound goes on the home page's map, and write src/map.json. Run it with `npm run map` after adding sounds.
// Deep sounds go left and high ones right; long ones go up. Spoken lines are left out, as they are recordings.
import { writeFileSync } from 'node:fs';
import { exhibits } from '../src/exhibits/index.ts';
import { streamToAudio } from '../src/lib/audio.ts';

const RATE = 48000, WIDTH = 1200, HEIGHT = 560, EDGE = 24, APART = 45;

const points = exhibits.flatMap(({ game }) => game.sounds.filter((s) => !s.engine.recording).map((s) => {
  const audio = streamToAudio(s.engine.render(s.params, 30 * game.clock, game.clock), game.clock, RATE);
  // How fast the wave moves for its size says how high it sounds
  let moves = 0, size = 0;
  for (let i = 1; i < audio.length; i++) { moves += (audio[i] - audio[i - 1]) ** 2; size += audio[i] ** 2; }
  return { game: game.id, sound: s.slug, hz: (Math.sqrt(moves / (size || 1)) * RATE) / (2 * Math.PI), seconds: audio.length / RATE, x: 0, y: 0 };
}));

/** From 0 to 1, partly by rank, so that crowds spread out. */
const place = (of: (p: (typeof points)[number]) => number) => {
  const all = points.map(of).sort((a, b) => a - b), least = all[0], most = all.at(-1)!;
  return (p: (typeof points)[number]) => (0.55 * all.indexOf(of(p))) / (all.length - 1) + (0.45 * (of(p) - least)) / (most - least);
};
const across = place((p) => Math.log(p.hz)), up = place((p) => Math.log(p.seconds));
for (const p of points) { p.x = 30 + across(p) * (WIDTH - 60); p.y = HEIGHT - 30 - up(p) * (HEIGHT - 60); }

// Push apart any that overlap
for (let round = 0; round < 900; round++) for (let i = 0; i < points.length; i++) for (let j = 0; j < i; j++) {
  const a = points[i], b = points[j], dx = a.x - b.x || 0.1, dy = a.y - b.y || 0.1, far = Math.hypot(dx, dy);
  if (far < APART) { const push = (APART - far) / 2 / far; a.x += dx * push; a.y += dy * push; b.x -= dx * push; b.y -= dy * push; }
  for (const p of [a, b]) { p.x = Math.min(WIDTH - EDGE, Math.max(EDGE, p.x)); p.y = Math.min(HEIGHT - EDGE, Math.max(EDGE, p.y)); }
}

const lines = points.map((p) => JSON.stringify({ game: p.game, sound: p.sound, seconds: +p.seconds.toFixed(2), x: +((p.x / WIDTH) * 100).toFixed(2), y: +((p.y / HEIGHT) * 100).toFixed(2) }));
writeFileSync(new URL('../src/map.json', import.meta.url), `[\n${lines.join(',\n')}\n]\n`);
console.log(`Placed ${points.length} sounds`);
