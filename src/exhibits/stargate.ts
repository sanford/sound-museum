import { POWER_ON_SEED } from '../engines/dac.ts';
import { bomb, burst, crackle, pulse, retriggered, rumble, wavetable } from '../engines/index.ts';
import type { Engine } from '../engines/types.ts';
import { STARGATE_GWAVE, WARP_PRESET } from './stargate-data.ts';

/** Parameter values are numbers, or lists for a drawable `wave` and `pattern`. */
export type Params = Record<string, number | number[]>;
export interface Sound { name: string; note: string; params: Params; engine: Engine<Params> }

function sound<P extends object>(name: string, note: string, engine: Engine<P>, params: P): Sound {
  return { name, note, engine: engine as unknown as Engine<Params>, params: params as unknown as Params };
}

const seed = POWER_ON_SEED;
const wavetablePreset = (command: number) => STARGATE_GWAVE.find((s) => s.command === command)!.params;

/**
 * The rest of the wavetable sounds. Names come from the comments in the original game source,
 * translated to the names players know (its "UFO" is the Baiter, "tie" the Bomber, "probe" the Pod
 * and "schitz" the Mutant).
 */
const WAVETABLE_SOUNDS: [command: number, name: string, note: string][] = [
  [0x0b, 'Lander pick-up', 'A Lander grabbing a human. The same sound plays when you press 2 Players Start.'],
  [0x08, 'Human caught', 'Catching a falling human. The game plays it three times, ten video frames apart. It also plays once if you press Inviso with none left.'],
  [0x0d, 'Bonus catch', 'A rare 2,000-point catch that ends the wave.'],
  [0x06, 'Lander hit', 'Shooting a Lander.'],
  [0x05, 'Pod hit', 'Shooting a Pod.'],
  [0x07, 'Baiter or Swarmer hit', 'Shooting a Baiter or a Swarmer.'],
  [0x01, 'Bomber hit', 'Shooting a Bomber.'],
  [0x03, 'Lander or Baiter shot', 'A Lander or Baiter firing at you.'],
  [0x09, 'Mutant shot', 'A Mutant firing at you.'],
  [0x0c, 'Swarmer shot', 'A Swarmer firing at you.'],
  [0x02, 'Yllabian shot', 'A Yllabian firing at you. The game restarts it every eight video frames, so you normally only hear the beginning.'],
  [0x04, 'Sound 04', 'This is in the sound board, but we have not found anything in the game that plays it.'],
];

/**
 * Start, Coin, Fire, Thrust and Smart Bomb were confirmed by watching the running game send them.
 */
export const stargate = {
  title: 'Stargate',
  credit: 'Williams Electronics, 1981',
  clock: 3579545 / 4,
  sounds: [
    sound('Start', 'Pressing 1 Player Start. One 72-sample sine wave plays 256 times. After every pass each sample loses about a sixteenth of its original value and wraps round below zero, so the smooth wave breaks into jagged harmonics as it goes.', wavetable, wavetablePreset(0x0a)),
    sound('Coin', 'Inserting a coin. A steady tone whose pulse edge moves along one count each cycle, so it sweeps from thin to full and back to thin without changing pitch.', pulse, { delay: 18, steps: 128 }),
    sound('Fire', 'The laser. Random on/off noise that starts fast and loud, then gets slower and quieter with every step. In play, the next sound usually cuts it off early.', burst, { level: 255, fade: 1, startDelay: 1, delayStep: 1, count: 32, seed }),
    sound('Thrust', 'Holding Thrust. The output glides from one random level to the next, slowly enough to dull the noise into a roar. It runs until the game sends another sound.', rumble, { speed: 3, randomSpeed: 0, slows: 0, hold: 20, segment: 0xf91c, slowShift: 3, seed }),
    sound('Thrust released', 'Letting go of Thrust. The same roar at a third of the speed, which leaves a low background rumble.', rumble, { speed: 1, randomSpeed: 0, slows: 0, hold: 20, segment: 0xf913, slowShift: 3, seed }),
    sound('Smart Bomb', 'The game fires six crackles, four video frames apart, each cutting off the last. Then a burst of noise slows down until it stops.', bomb, { zaps: 6, zapFrames: 4, zapDelayStep: 1, zapCount: 3, speed: 255, segment: 1000, slowShift: 3, seed }),
    sound('Appear', 'Enemies materialising. Random clicks that speed up into a hiss.', crackle, { startDelay: 192, delayStep: -2, count: 16, seed }),
    sound('Warp', 'Warping ahead through the Stargate. The game restarts one sound 128 times, first every two video frames and then on every frame. Each restart raises the pitch a little.', retriggered, { ...WARP_PRESET, slowHits: 32, slowFrames: 2, fastHits: 96, fastFrames: 1 }),
    ...WAVETABLE_SOUNDS.map(([command, name, note]) => sound(name, note, wavetable, wavetablePreset(command))),
  ],
};
