import { defender } from './defender.ts';
import { joust } from './joust.ts';
import { pacman } from './pacman.ts';
import { qbert } from './qbert.ts';
import { robotron } from './robotron.ts';
import { sinistar } from './sinistar.ts';
import { stargate } from './stargate.ts';
import type { Sound } from './types.ts';

/** The games on show, in the order they appear on the home page, with the screenshot and the line of text on each card. */
export const exhibits = [
  { game: defender, cover: 'Human caught', hook: 'Every sound in the game fits in 2 KB. Hear what one tiny wave can do.' },
  { game: stargate, cover: 'Lander absorbs human', hook: 'The follow-up to Defender. Nearly the same sound program, with a new crowd of enemies.' },
  { game: robotron, cover: 'Grunts march', hook: `The busiest room in the museum, with ${robotron.sounds.length} sounds to take apart.` },
  { game: joust, cover: 'Pterodactyl hit', hook: 'Hear how coin flips turn into the whoosh of a wing.' },
  { game: sinistar, cover: 'Stand-in roar', hook: 'The one that talks. Meet the voice, and the chip behind it.' },
  { game: qbert, cover: 'Q*bert falls', hook: 'A hop, a snake and a flying disc, nearly all from one smooth wave. Our first game that isn’t from Williams.' },
  { game: pacman, cover: 'Ghosts turn blue', hook: 'Waka, waka, waka. A chip reads tiny waves by itself, and the game just tells it how fast.' },
];

/** Ideas that turn up in game after game, with sounds that use each one. The first can be played on the home page. */
export const TRICKS: { title: string; term: string; text: string; from: [game: string, sound: string][]; /** Swap the wave by hand, in place of a player. */ swap?: true }[] = [
  { title: 'Reuse one tiny wave', term: 'Wavetable', text: 'Store one short wave. Play it over and over, and change its speed or its shape as it goes. Music programs such as Serum 2 and Vital are built on the same idea.', from: [['defender', 'Start'], ['stargate', 'Pod hit'], ['defender', 'Lander pick-up'], ['stargate', 'Mutant shot']] },
  { title: 'Flip a coin', term: 'Noise', text: 'Push the speaker in or out at random. Fast flips hiss. Slow flips crackle.', from: [['defender', 'Fire'], ['joust', 'Wing up'], ['stargate', 'Appear'], ['robotron', 'Tank hit']] },
  { title: 'Use just two numbers', term: 'Square wave', text: 'Send the speaker a high number, wait, send a low one, wait. A shorter wait makes a higher note.', from: [['defender', 'Free ship'], ['stargate', 'Human lands'], ['robotron', 'Extra man'], ['joust', 'Game start']] },
  { title: 'Start again before it ends', term: 'Retriggering', text: 'Play a short blip, then cut it off and start it again. Do that many times and it turns into something new.', from: [['stargate', 'Warp'], ['defender', 'Lander absorbs human'], ['robotron', 'Human reprogrammed'], ['robotron', 'Wave start']] },
  { title: 'Join two sounds', term: 'Sequencing', text: 'Play one sound, then cut to another. A falling note and a burst of noise make a hit.', from: [['stargate', 'Phred or Big Red hit'], ['stargate', 'Munchie hit'], ['robotron', 'Grunt hit'], ['robotron', 'Brain hit']] },
  { title: 'Build it out of bricks', term: 'Walsh functions', text: 'Stack up simple blocky waves to make a complicated one. Swap the bricks as it plays and the sound changes.', from: [['joust', 'Pterodactyl scream'], ['joust', 'Skid'], ['joust', 'Stop']] },
  { title: 'Let a chip read the wave', term: 'Wavetable chip', text: 'In Pac-Man, a chip does the playing. It reads a list of 32 numbers over and over, and the game just says which list, how fast and how loud. Swap the list, and the note stays just as high but sounds like another instrument.', from: [['pacman', 'Eating dots'], ['pacman', 'Ghosts turn blue'], ['pacman', 'Eyes going home'], ['pacman', 'Coin']], swap: true },
];

/** Look a sound up by its game and its name. */
export function look(id: string, name: string) {
  const { game } = exhibits.find((e) => e.game.id === id)!;
  return { game, sound: game.sounds.find((s) => s.name === name) as Sound };
}
