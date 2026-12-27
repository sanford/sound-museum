import { hitThenBlast } from '../engines/combo.ts';
import { POWER_ON_SEED } from '../engines/dac.ts';
import { burst, crackle, explosion, pulse, retriggered, riser, risingSquare, rumble, scream, square, wavetable } from '../engines/index.ts';
import { LASER } from '../engines/noise.ts';
import type { Slot } from '../engines/slot.ts';
import type { GWaveParams } from '../engines/gwave.ts';
import type { Engine } from '../engines/types.ts';
import { modernStart, type Recipe } from '../recipes/templates.ts';
import { STARGATE_GWAVE, WARP_PRESET } from './stargate-data.ts';

/** Parameter values are numbers, or lists for a drawable `wave` and `pattern`. */
export type Params = Record<string, number | number[]>;
export interface Sound { name: string;
  /** The sound's place in the page address. */
  slug: string; note: string; picture?: string; icon?: string; params: Params; engine: Engine<Params>; slot?: Slot;
  /** The sound as recipes, written from the settings given. */
  recipes(params: Params): Recipe[];
}

/** Sounds we have not caught on screen. The rest have a screenshot in public/stargate. */
const NO_PICTURE = new Set(['Planet explodes', 'Free ship', 'Sound 04', 'Sound 1D']);

function sound<P extends object>(name: string, note: string, engine: Engine<P>, params: P, frames?: number, repeats = 1): Sound {
  const file = name.toLowerCase().replaceAll(' ', '-');
  const picture = NO_PICTURE.has(name) ? undefined : `stargate/${file}.png`;
  const icon = name.startsWith('Sound ') ? undefined : `stargate/icon-${file}.png`;
  return { name, slug: file, note, picture, icon, engine: engine as unknown as Engine<Params>, params: params as unknown as Params, slot: frames ? { frames, repeats } : undefined,
    recipes: (p) => [engine.recipe(p as unknown as P)] };
}

const seed = POWER_ON_SEED;
/** The crackle and explosion shared by the Smart Bomb, player death and planet. */
const BLAST = { zapDelayStep: 1, zapCount: 3, speed: 255, segment: 1000, slowShift: 3, seed };
/** The two-step sounds for shooting a chomper: a hit for 12 video frames, then the usual explosion. */
const HIT_BLAST = { hitFrames: 12, blastSpeed: BLAST.speed, segment: BLAST.segment, slowShift: BLAST.slowShift, seed };
const SCREAM = { pitch: 64, voices: 4, joinAt: 55, joinPitch: 65, hold: 256 };
const wavetablePreset = (command: number) => STARGATE_GWAVE.find((s) => s.command === command)!.params;

/**
 * The rest of the wavetable sounds. Names come from the comments in the original game source,
 * translated to the names players know (its "UFO" is the Baiter, "tie" the Bomber, "probe" the Pod
 * and "schitz" the Mutant).
 */
const WAVETABLE_SOUNDS: [command: number, name: string, note: string, frames?: number, repeats?: number][] = [
  [0x0b, 'Lander pick-up', 'A Lander grabbing a human. The same sound plays when you press 2 Players Start.', 16],
  [0x08, 'Human caught', 'Catching a falling human. The game plays it three times, ten video frames apart. It also plays once if you press Inviso with none left.', 10, 3],
  [0x0d, 'Bonus catch', 'A rare 2,000-point catch that ends the wave.', 48],
  [0x06, 'Lander hit', 'Shooting a Lander.', 10],
  [0x05, 'Pod hit', 'Shooting a Pod.', 16],
  [0x07, 'Baiter or Swarmer hit', 'Shooting a Baiter or a Swarmer.', 8],
  [0x01, 'Bomber hit', 'Shooting a Bomber.', 10],
  [0x03, 'Lander or Baiter shot', 'A Lander or Baiter firing at you.', 8],
  [0x09, 'Mutant shot', 'A Mutant firing at you.', 48],
  [0x0c, 'Swarmer shot', 'A Swarmer firing at you.', 24],
  [0x02, 'Yllabian shot', 'A Yllabian firing at you. The game restarts it every eight video frames, so you normally only hear the beginning.', 8, 3],
  [0x04, 'Sound 04', 'This is in the sound board, but we have not found anything in the game that plays it.'],
];

/**
 * Start, Coin, Fire, Thrust and Smart Bomb were confirmed by watching the running game send them.
 */
export const stargate = {
  id: 'stargate',
  title: 'Stargate',
  /** The game's own title, colors cycling as on screen, and a still for people who prefer less motion. */
  logo: { moving: 'stargate/title.webp', still: 'stargate/title.png' },
  credit: 'Williams Electronics, 1981',
  clock: 3579545 / 4,
  /** How the sound list is divided up. */
  groups: [
    ['Game', ['Start', 'Coin', 'Free ship']],
    ['Your ship', ['Fire', 'Thrust', 'Thrust released', 'Smart Bomb', 'Warp', 'Player death']],
    ['Humans', ['Lander pick-up', 'Lander absorbs human', 'Human scream', 'Human caught', 'Human lands', 'Bonus catch', 'Planet explodes']],
    ['Enemies', ['Appear', 'Lander or Baiter shot', 'Mutant shot', 'Swarmer shot', 'Yllabian shot', 'Munchie launch', 'Lander hit', 'Bomber hit', 'Pod hit', 'Baiter or Swarmer hit', 'Phred or Big Red hit', 'Munchie hit']],
    ['Unassigned', ['Sound 04', 'Sound 1D']],
  ] as [name: string, sounds: string[]][],
  sounds: [
    sound('Start', 'Pressing 1 Player Start. One 72-sample sine wave plays 256 times. After every pass each sample loses about a sixteenth of its original value and wraps around below zero, so the smooth wave breaks into jagged harmonics as it goes. The CPU needs 6 ms to work out each fade, and that pause is about half of what you hear.', wavetable, wavetablePreset(0x0a), 64),
    sound('Coin', 'Inserting a coin. A steady tone whose pulse edge moves along one count each cycle, so it sweeps from thin to full and back to thin without changing pitch.', pulse, { delay: 18, steps: 128 }, 24),
    sound('Fire', 'The laser. Random on/off noise that starts fast and loud, then gets slower and quieter with every step. In play, the next sound usually cuts it off early.', burst, { ...LASER, seed }, 48),
    sound('Thrust', 'Holding Thrust. The output glides from one random level to the next, slowly enough to dull the noise into a roar. It runs until the game sends another sound.', rumble, { speed: 3, randomSpeed: 0, slows: 0, hold: 20, segment: 0xf91c, slowShift: 3, seed }),
    sound('Thrust released', 'Letting go of Thrust. The same roar at a third of the speed, which leaves a low background rumble.', rumble, { speed: 1, randomSpeed: 0, slows: 0, hold: 20, segment: 0xf913, slowShift: 3, seed }),
    sound('Smart Bomb', 'The game fires six crackles, four video frames apart, each cutting off the last. Then a burst of noise slows down until it stops.', explosion, { ...BLAST, laserFrames: 0, zaps: 6, zapFrames: 4, blasts: 1, blastFrames: 16 }, 40),
    sound('Player death', 'Losing your ship. Two crackles, eight video frames apart, then the same explosion as the Smart Bomb.', explosion, { ...BLAST, laserFrames: 0, zaps: 2, zapFrames: 8, blasts: 1, blastFrames: 32 }, 48),
    sound('Planet explodes', 'The ground blowing up. A flash of laser noise and two crackles, then the explosion starts, and starts again ten video frames later.', explosion, { ...BLAST, laserFrames: 4, zaps: 2, zapFrames: 6, blasts: 2, blastFrames: 10 }, 36),
    sound('Appear', 'Enemies materializing. Random clicks that speed up into a hiss.', crackle, { startDelay: 192, delayStep: -2, count: 16, seed }, 48),
    sound('Warp', 'Warping ahead through the Stargate. The game restarts one sound 128 times, first every two video frames and then on every frame. Each restart raises the pitch a little.', retriggered, { ...WARP_PRESET, slowHits: 32, slowFrames: 2, fastHits: 96, fastFrames: 1 }),
    sound('Lander absorbs human', 'A Lander pulling its human inside, about to become a Mutant. The game restarts a buzzing sweep on every video frame, higher each time.', risingSquare, { triggers: 10, frames: 1, secondStep: 24, secondEnd: 65, hold: 1152 }),
    sound('Human scream', 'A human falling. A square wave slides down, joined by up to three echoes, each half as loud as the last.', scream, SCREAM, 16),
    sound('Human lands', 'A human reaching the ground safely, either because you set them down or because they only fell a short way. A square wave whose second half keeps shrinking.', square, { firstDelay: 40, firstStep: 0, secondDelay: 129, secondStep: -4, secondEnd: 1, restartStep: -4, hold: 512, level: 255 }, 24),
    sound('Free ship', 'Earning an extra ship. Forty quick sweeps, each starting slightly higher than the last.', square, { firstDelay: 40, firstStep: 0, secondDelay: 1, secondStep: 8, secondEnd: 129, restartStep: -1, hold: 512, level: 255 }, 32),
    ...WAVETABLE_SOUNDS.map(([command, name, note, frames, repeats]) => sound(name, note, wavetable, wavetablePreset(command), frames, repeats)),
    sound('Munchie launch', 'Phred or Big Red spitting out a Munchie. They turn up when you take too long to clear a wave. One short waveform plays faster and faster until its 16-bit counter overflows. Left alone it runs for 28 seconds and dissolves into strange overtones.', riser, { wave: [140, 91, 182, 64, 191, 73, 164, 115, 115, 164, 73, 191, 64, 182, 91, 140], speed: 100, rise: 1 }, 16),
    sound('Phred or Big Red hit', 'Shooting one of the big chompers. The Bomber hit plays for twelve video frames, then the explosion cuts in.', hitThenBlast(wavetable), { ...wavetablePreset(0x01), ...HIT_BLAST }, 20),
    sound('Munchie hit', 'Shooting a Munchie. The start of the Human scream plays for twelve video frames, then the explosion cuts in.', hitThenBlast(scream), { ...SCREAM, ...HIT_BLAST }, 20),
    sound('Sound 1D', 'A faster version of Free ship. Its settings are in the sound board, but we have not found anything in the game that plays it.', square, { firstDelay: 64, firstStep: 0, secondDelay: 1, secondStep: 16, secondEnd: 225, restartStep: -1, hold: 128, level: 255 }),
  ],
};

const start = stargate.sounds[0];
start.recipes = (p) => [start.engine.recipe(p), modernStart(p as unknown as GWaveParams, stargate.clock)];
