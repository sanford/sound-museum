import { effect, munch, wilt } from '../engines/index.ts';
import { CHIP_CLOCK, CHIP_WAVES as W, type EffectParams } from '../engines/pacman.ts';
import type { Engine } from '../engines/types.ts';
import { files, type Exhibit, type Params, type Sound } from './types.ts';

function sound<P extends object>(name: string, note: string, engine: Engine<P>, params: P): Sound {
  return { name, note, ...files('pacman', name, true), engine: engine as unknown as Engine<Params>, params: params as unknown as Params, recipes: (p) => [engine.recipe(p as unknown as P)] };
}
const plain = { turn: 0, climb: 0, fade: 0, louder: 0 };
/** The five sirens are the same sound. Each one starts higher and turns around sooner. */
const siren = (pitch: number, step: number, frames: number): EffectParams => ({ ...plain, wave: W.triangle, pitch, octave: 7, step, frames, slides: 14, turn: 1, loud: 6 });

export const pacman: Exhibit = {
  id: 'pacman',
  title: 'Pac-Man',
  logo: { moving: 'pacman/title.webp', still: 'pacman/title.png' },
  credit: 'Namco',
  year: 1980,
  clock: CHIP_CLOCK,
  groups: [
    ['Pac-Man', ['Eating dots', 'Eating fruit', 'Caught by a ghost']],
    ['Ghosts', ['Siren 1', 'Siren 2', 'Siren 3', 'Siren 4', 'Siren 5', 'Ghosts turn blue', 'Ghost eaten', 'Eyes going home']],
    ['Game', ['Coin', 'Extra life']],
  ],
  notes: {
    text: [
      'Pac-Man works in a different way from the other games here. In those, a small computer works out every single point of the wave. In Pac-Man, a sound chip reads short waves from its memory, all by itself. The game only tells it which wave to use, how fast to read it and how loud to be.',
      'Reading a stored wave over and over is called wavetable synthesis. The idea is older than arcade games: Max Mathews was doing it on a room-sized computer in 1958. Now it’s popular again. Music programs such as Serum 2 and Vital are built around it. Their lists are longer, and they can glide from one wave to the next while a note plays.',
      'The chip can read three waves at once. That’s why you can hear the siren, the dots and a coin at the same time. In our other games, a new sound effect nearly always cuts off the last one.',
      'Every sound effect goes through the same small player. Each has just eight numbers that say where to start, how far to slide and when to turn around. Change those numbers and a siren becomes a coin.',
      'The game changes its sounds 60 times a second, once for every picture it draws.',
      'We left out the tune that starts a game and the one between rounds, because they’re pieces of music, and those belong to the people who wrote them.',
    ],
    specs: [
      ['Sound chip', 'Namco’s own design, with three voices. Each reads a wave of 32 steps, 96,000 times a second'],
      ['Waves', 'Eight for these sounds, in a memory of 256 numbers from 0 to 15'],
      ['Loudness', '16 levels for each voice'],
      ['CPU', 'Zilog Z80 at 3.072 MHz. It runs the game and the sounds'],
      ['Screen', '224 by 288 pixels, a wide screen turned on its side, 60.6 frames a second'],
    ],
  },
  makers: {
    text: [
      'Toshio Kai made the sounds of Pac-Man. They were among the last things to go into the game. Toru Iwatani, who designed it, made eating noises for Kai to show what he wanted.',
      'Shigeo Funaki programmed the game. The game first came out in Japan as Puck Man, and that’s the version we listened to.',
    ],
    people: [
      ['Toshio Kai', 'Sound'],
      ['Toru Iwatani', 'Game design'],
      ['Shigeo Funaki', 'Program'],
    ],
    sources: [
      ['Pac-Man on Wikipedia', 'https://en.wikipedia.org/wiki/Pac-Man'],
      ['How MAME describes the sound chip', 'https://github.com/mamedev/mame/blob/master/src/devices/sound/namco.cpp'],
      ['Wavetable synthesis on Wikipedia', 'https://en.wikipedia.org/wiki/Wavetable_synthesis'],
      ['Serum 2 at MusicRadar', 'https://www.musicradar.com/music-tech/serum-2-just-dropped-one-of-the-greatest-soft-synths-of-all-time-gets-a-massive-update-and-its-completely-free-for-existing-users'],
      ['Vital', 'https://vital.audio/'],
    ],
  },
  sounds: [
    sound('Eating dots', 'Waka, waka, waka. It’s really two sounds. One dot slides up, the next slides down.', munch, { wave: W.hills, low: 4, high: 24, octave: 8, step: 3, frames: 5, gap: 4, bites: 10, loud: 12 }),
    sound('Eating fruit', 'Grabbing the cherry, or another prize, from under the ghosts’ house. The pitch dives and climbs right back.', effect, { ...plain, wave: W.triangle, pitch: 12, octave: 9, step: -1, frames: 12, slides: 2, turn: 1, loud: 15 }),
    sound('Caught by a ghost', 'Pac-Man folds up and bursts. A wobble sinks lower and lower, and then come two pops.', wilt, { wave: W.bumpy, pitch: 32, frames: 6, sink: 2, softer: 1, length: 68, pops: 2, leap: 1 }),

    sound('Siren 1', 'It plays all through a round, while the ghosts are hunting. The game keeps it going until something else happens. We play it for a few seconds.', effect, siren(32, 4, 12)),
    sound('Siren 2', 'After 116 of the 244 dots, the siren changes. It starts higher and turns around sooner.', effect, siren(40, 5, 11)),
    sound('Siren 3', 'After 180 dots, it goes higher again.', effect, siren(48, 6, 10)),
    sound('Siren 4', 'After 212 dots, it slides faster still.', effect, siren(60, 7, 9)),
    sound('Siren 5', 'It plays for the last 16 dots of the maze. It’s the same sound as the first siren, but now it’s in a hurry.', effect, siren(72, 8, 8)),
    sound('Ghosts turn blue', 'Pac-Man ate a big dot, and now the ghosts are afraid. The same short climb, over and over, until they turn back.', effect, { ...plain, wave: W.shiver, pitch: 0, octave: 6, step: 6, frames: 8, slides: 22, loud: 10 }),
    sound('Ghost eaten', 'Pac-Man eats a blue ghost. One long climb, from a rumble to a buzz.', effect, { ...plain, wave: W.buzz, pitch: 0, octave: 4, step: 2, frames: 32, slides: 1, loud: 12 }),
    sound('Eyes going home', 'Only the ghost’s eyes are left, and they race back to the house. The same fast fall, again and again.', effect, { ...plain, wave: W.smooth, pitch: 112, octave: 8, step: -6, frames: 16, slides: 11, loud: 10 }),

    sound('Coin', 'Dropping in a coin. It’s so short that you hear a “boing”, not two slides.', effect, { ...plain, wave: W.hills, pitch: 32, octave: 7, step: -5, frames: 7, slides: 2, turn: 1, loud: 15 }),
    sound('Extra life', 'You get one at 10,000 points. A bell rings ten times.', effect, { ...plain, wave: W.jagged, pitch: 32, octave: 7, step: 0, frames: 12, slides: 10, loud: 15, fade: 1 }),
  ],
};
