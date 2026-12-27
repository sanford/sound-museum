import { defender } from './defender.ts';
import { joust } from './joust.ts';
import { robotron } from './robotron.ts';
import { sinistar } from './sinistar.ts';
import { stargate } from './stargate.ts';
import type { Sound } from './types.ts';

/** The games on show, in the order they appear on the home page, with a few screenshots for each. */
export const exhibits = [
  { game: defender, shots: ['Fire', 'Human caught', 'Planet explodes', 'Player death'] },
  { game: stargate, shots: ['Fire', 'Lander absorbs human', 'Warp', 'Human caught'] },
  { game: robotron, shots: ['Grunts march', 'Human reprogrammed', 'Wave start', 'Tank shot'] },
  { game: joust, shots: ['Egg hatches', 'Pterodactyl hit', 'Lava troll grabs', 'Bounty'] },
  { game: sinistar, shots: ['Sinistar grows', 'Explosion', 'Stand-in roar', 'Player death'] },
];

/** The sounds on the home page's playable wall: two rows of six, like the keys that play them. */
const WALL: [game: string, sound: string][] = [
  ['stargate', 'Start'], ['stargate', 'Coin'], ['stargate', 'Fire'], ['stargate', 'Smart Bomb'], ['stargate', 'Warp'], ['stargate', 'Player death'],
  ['stargate', 'Human scream'], ['stargate', 'Lander pick-up'], ['stargate', 'Mutant shot'], ['stargate', 'Pod hit'], ['stargate', 'Yllabian shot'], ['stargate', 'Phred or Big Red hit'],
];

export const wall = WALL.map(([id, name]) => {
  const { game } = exhibits.find((e) => e.game.id === id)!;
  return { game, sound: game.sounds.find((s) => s.name === name) as Sound };
});
